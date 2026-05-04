# Text extraction from uploaded files (PDF, DOCX, TXT/CSV)

import os
import logging

logger = logging.getLogger("client_portal")


def extract_text_from_pdf(file_path: str) -> str:
    """Extract text from PDF using pypdf."""
    try:
        from pypdf import PdfReader
        reader = PdfReader(file_path)
        text_parts = []
        for page in reader.pages:
            text = page.extract_text()
            if text:
                text_parts.append(text)
        return "\n".join(text_parts)
    except Exception as e:
        logger.warning(f"PDF text extraction failed: {e}")
        return ""


def extract_text_from_docx(file_path: str) -> str:
    """Extract text from DOCX."""
    try:
        import docx
        doc = docx.Document(file_path)
        return "\n".join([para.text for para in doc.paragraphs])
    except Exception as e:
        logger.warning(f"DOCX text extraction failed: {e}")
        return ""


def extract_text(file_path: str, original_name: str) -> str:
    """Extract text from a file based on its extension."""
    ext = os.path.splitext(original_name)[1].lower()
    if ext == ".pdf":
        return extract_text_from_pdf(file_path)
    elif ext in (".docx", ".doc"):
        return extract_text_from_docx(file_path)
    elif ext in (".txt", ".csv"):
        with open(file_path, "r", errors="replace") as f:
            return f.read()
    return ""
