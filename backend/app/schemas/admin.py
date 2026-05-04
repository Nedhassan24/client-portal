from typing import Optional
from pydantic import BaseModel


class UserRoleUpdate(BaseModel):
    role: str  # 'client', 'staff', or 'admin'


class UserStatusUpdate(BaseModel):
    is_active: bool


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    role: str
    is_active: bool

    class Config:
        from_attributes = True


# ── AI Settings schemas ──────────────────────────────────────────────

class AISettingsUpdate(BaseModel):
    """Payload for updating AI configuration."""
    ai_provider: Optional[str] = None  # "openai" or "anthropic"
    openai_api_key: Optional[str] = None
    openai_model: Optional[str] = None
    anthropic_api_key: Optional[str] = None
    anthropic_model: Optional[str] = None


class AISettingsOut(BaseModel):
    """Current AI configuration (keys are masked)."""
    ai_provider: str
    openai_configured: bool
    openai_key_masked: str
    openai_model: str
    anthropic_configured: bool
    anthropic_key_masked: str
    anthropic_model: str
    embedding_model: str
