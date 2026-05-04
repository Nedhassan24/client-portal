import os
import logging
from typing import Literal
from pydantic_settings import BaseSettings
from pydantic import Field
from functools import lru_cache

from cryptography.fernet import Fernet

logger = logging.getLogger("client_portal")


def _auto_generate_fernet_key() -> str:
    return Fernet.generate_key().decode()


class Settings(BaseSettings):
    # Security
    secret_key: str = "your_secret_key_change_me_in_production"
    algorithm: str = "HS256"
    access_token_expire_minutes: int = 1440  # 24 hours
    encryption_key: str = ""  # Fernet key; auto-generated if empty

    # Rate limiting
    rate_limit_auth: str = "5/minute"
    rate_limit_upload: str = "20/minute"

    # Database
    database_url: str = "sqlite:///./database.sqlite"

    # File storage
    upload_dir: str = "uploads"
    max_file_size_mb: int = 50
    allowed_extensions: list[str] = [".pdf", ".docx", ".doc", ".txt", ".csv", ".xlsx", ".xls", ".png", ".jpg", ".jpeg"]
    allowed_mime_types: list[str] = [
        "application/pdf",
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "application/msword",
        "text/plain",
        "text/csv",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "application/vnd.ms-excel",
        "image/png",
        "image/jpeg",
    ]

    # AI Provider selection
    ai_provider: str = "openai"  # "openai" or "anthropic"

    # OpenAI
    openai_api_key: str = ""
    openai_model: str = "gpt-4.1"
    openai_embedding_model: str = "text-embedding-3-small"  # kept for legacy reference
    openai_temperature: float = 0.0

    # Anthropic
    anthropic_api_key: str = ""
    anthropic_model: str = "claude-sonnet-4-20250514"
    anthropic_temperature: float = 0.0

    # Local embedding model (Sentence Transformers)
    embedding_model: str = "all-MiniLM-L6-v2"

    # ChromaDB
    chroma_persist_dir: str = "./chroma_db"
    chunk_size: int = 1000
    chunk_overlap: int = 200

    # Admin seed
    admin_email: str = ""
    admin_password: str = ""
    admin_name: str = "System Admin"

    # App
    app_title: str = "Client Portal API"
    cors_origins: list[str] = ["http://localhost:3000", "http://localhost:5173"]

    class Config:
        env_file = ".env"
        extra = "ignore"


@lru_cache()
def get_settings() -> Settings:
    settings = Settings()

    # Auto-generate encryption key if not provided so encryption is always on
    if not settings.encryption_key:
        settings.encryption_key = _auto_generate_fernet_key()
        logger.warning(
            "ENCRYPTION_KEY not set - auto-generated a temporary key. "
            "Files encrypted with this key will be unreadable after restart. "
            "Set ENCRYPTION_KEY in .env for persistent encryption."
        )

    return settings


def reload_settings() -> Settings:
    """Clear the settings cache and reload from environment/.env."""
    get_settings.cache_clear()
    return get_settings()


def get_active_api_key() -> str:
    """Return the API key for the currently selected AI provider."""
    settings = get_settings()
    if settings.ai_provider == "anthropic":
        return settings.anthropic_api_key
    return settings.openai_api_key


def get_active_model() -> str:
    """Return the model name for the currently selected AI provider."""
    settings = get_settings()
    if settings.ai_provider == "anthropic":
        return settings.anthropic_model
    return settings.openai_model


# Known placeholder values that should NOT be treated as real keys
PLACEHOLDER_KEYS = {
    "", "sk-your-key-here", "your-key-here", "your_key_here",
    "sk-...", "sk-xxx", "changeme", "CHANGE_ME",
}


def is_real_key(key: str) -> bool:
    """Return True only if the key looks like a real API key (not a placeholder)."""
    return bool(key) and key.strip().lower() not in {p.lower() for p in PLACEHOLDER_KEYS}


def is_ai_available() -> bool:
    """Check if the active AI provider has a real (non-placeholder) API key configured."""
    return is_real_key(get_active_api_key())


def update_env_file(updates: dict[str, str]):
    """Update or add key=value pairs in the .env file."""
    env_path = os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env")

    # Read existing lines
    lines = []
    if os.path.exists(env_path):
        with open(env_path, "r") as f:
            lines = f.readlines()

    # Track which keys we've updated
    updated_keys = set()

    new_lines = []
    for line in lines:
        stripped = line.strip()
        # Handle commented-out lines like "# OPENAI_API_KEY=..."
        if stripped.startswith("#"):
            # Check if this is a commented-out version of a key we want to set
            uncommented = stripped.lstrip("# ")
            key_part = uncommented.split("=")[0].strip() if "=" in uncommented else ""
            if key_part in updates:
                # Replace with the new value (uncommented)
                new_lines.append(f"{key_part}={updates[key_part]}\n")
                updated_keys.add(key_part)
                continue
        elif "=" in stripped and not stripped.startswith("#"):
            key_part = stripped.split("=")[0].strip()
            if key_part in updates:
                new_lines.append(f"{key_part}={updates[key_part]}\n")
                updated_keys.add(key_part)
                continue
        new_lines.append(line)

    # Add any keys that weren't found in the file
    for key, value in updates.items():
        if key not in updated_keys:
            new_lines.append(f"{key}={value}\n")

    with open(env_path, "w") as f:
        f.writelines(new_lines)

    # Also update environment variables so Settings picks them up
    for key, value in updates.items():
        os.environ[key] = value


def log_startup_warnings():
    settings = get_settings()

    if not is_ai_available():
        logger.warning(
            "No AI provider API key configured - AI features (summarization, chat) "
            "will be unavailable. Core features (upload, download, auth, audit) still work. "
            "Configure via Admin Panel or set OPENAI_API_KEY / ANTHROPIC_API_KEY in .env."
        )

    if settings.secret_key == "your_secret_key_change_me_in_production":
        logger.warning(
            "SECRET_KEY is using the default value - change it in .env for production."
        )
