# RAG chatbot route: ask questions about uploaded documents

import logging

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.models.document import Document
from app.schemas.document import ChatRequest
from app.services.auth import get_current_user
from app.services.audit import log_audit
from app.services.rag import query_documents, chat_with_context

logger = logging.getLogger("client_portal")

router = APIRouter(prefix="/api", tags=["chat"])


def _is_staff_or_admin(user: User) -> bool:
    return user.role in ("staff", "admin")


@router.post("/chat")
async def chat(
    request_obj: ChatRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """RAG chatbot: Ask questions about your uploaded documents."""
    if not request_obj.message.strip():
        raise HTTPException(status_code=400, detail="Message cannot be empty")

    # Determine the document owner's user_id for ChromaDB filtering
    rag_user_id = current_user.id  # Default: scope to current user
    is_privileged = _is_staff_or_admin(current_user)

    if request_obj.document_id is not None:
        doc = db.query(Document).filter(Document.id == request_obj.document_id).first()
        if not doc:
            raise HTTPException(status_code=404, detail="Document not found")
        if not is_privileged and doc.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Access denied")
        # Use the document owner's user_id for ChromaDB query (fixes staff RAG bug)
        rag_user_id = doc.user_id

    try:
        contexts = await query_documents(
            query=request_obj.message,
            user_id=rag_user_id if not is_privileged else None,
            document_id=request_obj.document_id,
            is_staff=is_privileged,
        )

        answer = await chat_with_context(request_obj.message, contexts)

        sources = []
        seen_docs = set()
        for ctx in contexts:
            doc_id = ctx.get("document_id")
            if doc_id and doc_id not in seen_docs:
                seen_docs.add(doc_id)
                sources.append({
                    "document_id": doc_id,
                    "document_name": ctx["document_name"],
                })

        log_audit(
            db, action="chat", user_id=current_user.id, user_email=current_user.email,
            resource_type="document", resource_id=request_obj.document_id,
            ip_address=request.client.host if request.client else None,
            details={"question_length": len(request_obj.message), "sources_found": len(sources)},
        )

        return {
            "answer": answer,
            "sources": sources,
        }

    except HTTPException:
        raise
    except Exception as e:
        logger.exception("Chat failed")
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
        raise HTTPException(status_code=500, detail=f"Chat failed: {str(e)}")
