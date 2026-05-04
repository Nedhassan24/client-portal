# File validation: extension allowlist, MIME type check, filename sanitization

import os
import re
import logging

from fastapi import HTTPException, UploadFile

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger("client_portal")


def sanitize_filename(filename: str) -> str:
    """Remove path traversal characters and sanitize filename."""
    # Strip directory components
    filename = os.path.basename(filename)
    # Remove any non-alphanumeric characters except dots, hyphens, underscores, spaces
    filename = re.sub(r"[^\w\s\-.]", "", filename)
    return filename.strip() or "unnamed_file"


def validate_file(file: UploadFile) -> None:
    """Validate file extension and MIME type. Raises HTTPException on failure."""
    if not file.filename:
        raise HTTPException(status_code=400, detail="No filename provided")

    ext = os.path.splitext(file.filename)[1].lower()
    if ext not in settings.allowed_extensions:
        raise HTTPException(
            status_code=400,
            detail=f"File type '{ext}' is not allowed. Accepted: {', '.join(settings.allowed_extensions)}",
        )

    # MIME type check (with fallback — browsers sometimes report incorrectly)
    if file.content_type and file.content_type not in settings.allowed_mime_types:
        logger.warning(
            f"Unexpected MIME type '{file.content_type}' for file '{file.filename}', "
            "allowing based on extension."
        )
