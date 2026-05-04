# Document routes: list, upload, download, and summarize

import os
import json
import uuid
import shutil
import logging
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, File, UploadFile, Form, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings
from app.database import get_db
from app.models.user import User
from app.models.document import Document
from app.services.auth import get_current_user, require_role
from app.services.audit import log_audit
from app.services.encryption import encrypt_file, decrypt_file_to_bytes, decrypt_to_tempfile
from app.services.file_validation import validate_file, sanitize_filename
from app.services.embedding import embed_document
from app.services.summarization import summarize_with_llm

settings = get_settings()
logger = logging.getLogger("client_portal")
limiter = Limiter(key_func=get_remote_address)

router = APIRouter(prefix="/api/documents", tags=["documents"])


def _is_staff_or_admin(user: User) -> bool:
    """Check if user has staff-level access (staff or admin)."""
    return user.role in ("staff", "admin")


@router.get("")
async def get_documents(
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    log_audit(
        db, action="view_documents", user_id=current_user.id, user_email=current_user.email,
        ip_address=request.client.host if request.client else None,
    )

    if _is_staff_or_admin(current_user):
        results = db.query(Document, User).join(User, Document.user_id == User.id).all()
        return [{
            "id": doc.id,
            "filename": doc.filename,
            "original_name": doc.original_name,
            "mime_type": doc.mime_type,
            "size": doc.size,
            "status": doc.status or "uploaded",
            "summary": json.loads(doc.summary) if doc.summary else None,
            "upload_date": doc.upload_date,
            "user_id": doc.user_id,
            "client_name": u.name,
            "client_email": u.email,
            "tax_year": doc.tax_year,
            "category": doc.category,
            "notes": doc.notes,
        } for doc, u in results]
    else:
        docs = db.query(Document).filter(Document.user_id == current_user.id).all()
        return [{
            "id": doc.id,
            "filename": doc.filename,
            "original_name": doc.original_name,
            "mime_type": doc.mime_type,
            "size": doc.size,
            "status": doc.status or "uploaded",
            "summary": json.loads(doc.summary) if doc.summary else None,
            "upload_date": doc.upload_date,
            "user_id": doc.user_id,
            "tax_year": doc.tax_year,
            "category": doc.category,
            "notes": doc.notes,
        } for doc in docs]


@router.post("/upload")
@limiter.limit(settings.rate_limit_upload)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    tax_year: Optional[str] = Form(None),
    category: Optional[str] = Form(None),
    notes: Optional[str] = Form(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # --- Validate file ---
    validate_file(file)
    sanitized_name = sanitize_filename(file.filename)
    file_extension = os.path.splitext(sanitized_name)[1]
    unique_filename = f"{uuid.uuid4()}{file_extension}"
    file_path = os.path.join(settings.upload_dir, unique_filename)

    # Save file to disk
    with open(file_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    # --- Validate file size ---
    file_size = os.path.getsize(file_path)
    max_bytes = settings.max_file_size_mb * 1024 * 1024
    if file_size > max_bytes:
        os.remove(file_path)
        raise HTTPException(
            status_code=400,
            detail=f"File too large ({file_size / (1024*1024):.1f} MB). Maximum allowed: {settings.max_file_size_mb} MB.",
        )

    # --- Save DB record first to get a real document ID ---
    new_doc = Document(
        filename=unique_filename,
        original_name=sanitized_name,
        mime_type=file.content_type,
        size=file_size,
        status="uploaded",
        user_id=current_user.id,
        firm_id=current_user.firm_id,
        tax_year=tax_year,
        category=category,
        notes=notes,
        encrypted=0,
    )
    db.add(new_doc)
    db.commit()
    db.refresh(new_doc)

    # --- Embed document BEFORE encryption (needs plaintext) ---
    # Embeddings use local Sentence Transformers — no API key needed
    chunks_stored = 0
    try:
        chunks_stored = await embed_document(
            document_id=new_doc.id,
            user_id=current_user.id,
            file_path=file_path,
            original_name=sanitized_name,
            tax_year=tax_year,
            category=category,
        )
        if chunks_stored > 0:
            new_doc.status = "indexed"
            db.commit()
            logger.info(f"Indexed {chunks_stored} chunks for document {new_doc.id}")
    except Exception as e:
        logger.warning(f"Embedding failed during upload: {e}")

    # --- Encrypt file at rest ---
    is_encrypted = encrypt_file(file_path)
    if is_encrypted:
        new_doc.encrypted = 1
        db.commit()

    log_audit(
        db, action="upload", user_id=current_user.id, user_email=current_user.email,
        resource_type="document", resource_id=new_doc.id,
        ip_address=request.client.host if request.client else None,
        details={
            "filename": sanitized_name,
            "size": file_size,
            "encrypted": is_encrypted,
            "category": category,
            "tax_year": tax_year,
            "chunks_indexed": chunks_stored,
        },
    )

    return {"message": "File uploaded successfully", "document_id": new_doc.id}


@router.post("/{document_id}/summarize")
async def summarize_document(
    document_id: int,
    request: Request,
    current_user: User = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    """Summarize a document using OpenAI structured output. Staff/admin only."""
    doc = db.query(Document).filter(Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    file_path = os.path.join(settings.upload_dir, doc.filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Physical file not found")

    try:
        doc.status = "processing"
        db.commit()

        # Decrypt to temp file if needed for summarization
        is_encrypted = bool(doc.encrypted)
        if is_encrypted:
            tmp_path = decrypt_to_tempfile(file_path, True, suffix=os.path.splitext(doc.original_name)[1])
            try:
                summary_data = await summarize_with_llm(tmp_path, doc.original_name)
            finally:
                os.unlink(tmp_path)
        else:
            summary_data = await summarize_with_llm(file_path, doc.original_name)

        doc.summary = summary_data.model_dump_json()
        doc.status = "summarized"
        db.commit()

        log_audit(
            db, action="summarize", user_id=current_user.id, user_email=current_user.email,
            resource_type="document", resource_id=document_id,
            ip_address=request.client.host if request.client else None,
        )

        return {
            "document_id": document_id,
            "status": "summarized",
            "summary": summary_data.model_dump(),
        }

    except HTTPException:
        # Let 503 (AI not configured) and other HTTP errors pass through cleanly
        doc.status = "error"
        db.commit()
        raise
    except Exception as e:
        logger.exception(f"Summarization failed for document {document_id}")
        doc.status = "error"
        db.commit()
        # Surface provider errors as friendly messages instead of generic 500
        err_msg = str(e).lower()
        if "401" in err_msg or "auth" in err_msg or "api key" in err_msg:
            raise HTTPException(
                status_code=503,
                detail="AI provider rejected the API key. Check your key in Admin Panel → AI Configuration.",
            )
        if "404" in err_msg or "not_found" in err_msg or "model" in err_msg:
            raise HTTPException(
                status_code=503,
                detail=f"AI provider could not find the requested model. Select a valid model in Admin Panel → AI Configuration. ({e})",
            )
        raise HTTPException(status_code=500, detail=f"Summarization failed: {str(e)}")


@router.get("/download/{filename}")
async def download_document(
    filename: str,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = db.query(Document).filter(Document.filename == filename).first()
    if not doc:
        raise HTTPException(status_code=404, detail="File not found")

    if not _is_staff_or_admin(current_user) and doc.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")

    file_path = os.path.join(settings.upload_dir, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Physical file not found")

    log_audit(
        db, action="download", user_id=current_user.id, user_email=current_user.email,
        resource_type="document", resource_id=doc.id,
        ip_address=request.client.host if request.client else None,
        details={"filename": doc.original_name},
    )

    # Decrypt on-the-fly for download
    is_encrypted = bool(doc.encrypted)
    if is_encrypted:
        plaintext = decrypt_file_to_bytes(file_path, True)
        return Response(
            content=plaintext,
            media_type=doc.mime_type,
            headers={"Content-Disposition": f'attachment; filename="{doc.original_name}"'},
        )

    return FileResponse(
        file_path,
        media_type=doc.mime_type,
        filename=doc.original_name,
    )
