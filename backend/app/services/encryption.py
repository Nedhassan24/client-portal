# File encryption at rest using Fernet (AES-128-CBC + HMAC-SHA256)
import logging
import tempfile
from typing import Optional

from cryptography.fernet import Fernet

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger("client_portal")


def get_fernet() -> Optional[Fernet]:
    if settings.encryption_key:
        try:
            return Fernet(settings.encryption_key.encode())
        except Exception:
            logger.warning("Invalid ENCRYPTION_KEY - files will NOT be encrypted at rest.")
    return None


def encrypt_file(file_path: str) -> bool:
    """Encrypt a file in-place. Returns True if encryption succeeded."""
    fernet = get_fernet()
    if not fernet:
        return False
    try:
        with open(file_path, "rb") as f:
            plaintext = f.read()
        ciphertext = fernet.encrypt(plaintext)
        with open(file_path, "wb") as f:
            f.write(ciphertext)
        return True
    except Exception as e:
        logger.error(f"File encryption failed: {e}")
        return False


def decrypt_file_to_bytes(file_path: str, is_encrypted: bool) -> bytes:
    """Read a file and decrypt if needed."""
    with open(file_path, "rb") as f:
        data = f.read()
    if is_encrypted:
        fernet = get_fernet()
        if fernet:
            data = fernet.decrypt(data)
    return data


def decrypt_to_tempfile(file_path: str, is_encrypted: bool, suffix: str = "") -> str:
    """Decrypt to a temp file and return its path. Caller must clean up."""
    data = decrypt_file_to_bytes(file_path, is_encrypted)
    tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
    tmp.write(data)
    tmp.close()
    return tmp.name
