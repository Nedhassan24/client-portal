# Admin routes: user management + AI settings configuration

from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from app.config import get_settings, reload_settings, update_env_file, is_ai_available
from app.database import get_db
from app.models.user import User
from app.schemas.admin import (
    UserRoleUpdate, UserStatusUpdate, UserOut,
    AISettingsUpdate, AISettingsOut,
)
from app.services.auth import require_role
from app.services.audit import log_audit

VALID_ROLES = {"client", "staff", "admin"}
VALID_PROVIDERS = {"openai", "anthropic"}

router = APIRouter(prefix="/api/admin", tags=["admin"])


def _mask_key(key: str) -> str:
    """Mask an API key for safe display: show first 4 and last 4 chars."""
    if not key:
        return ""
    if len(key) <= 12:
        return key[:3] + "..." + key[-2:]
    return key[:7] + "..." + key[-4:]


# ── User Management ─────────────────────────────────────────────────

@router.get("/users", response_model=List[UserOut])
async def list_users(
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    """List all users. Admin only."""
    users = db.query(User).order_by(User.id).all()

    log_audit(
        db, action="admin_list_users", user_id=current_user.id, user_email=current_user.email,
        resource_type="user",
        ip_address=request.client.host if request.client else None,
    )

    return users


@router.patch("/users/{user_id}/role")
async def change_user_role(
    user_id: int,
    body: UserRoleUpdate,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    """Change a user's role. Admin only."""
    if body.role not in VALID_ROLES:
        raise HTTPException(status_code=400, detail=f"Invalid role. Must be one of: {', '.join(VALID_ROLES)}")

    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    # Prevent admin from demoting themselves (safety)
    if target.id == current_user.id and body.role != "admin":
        raise HTTPException(status_code=400, detail="Cannot change your own admin role. Ask another admin.")

    old_role = target.role
    target.role = body.role
    db.commit()

    log_audit(
        db, action="admin_change_role", user_id=current_user.id, user_email=current_user.email,
        resource_type="user", resource_id=user_id,
        ip_address=request.client.host if request.client else None,
        details={"target_email": target.email, "old_role": old_role, "new_role": body.role},
    )

    return {"message": f"User {target.email} role changed from '{old_role}' to '{body.role}'"}


@router.patch("/users/{user_id}/status")
async def change_user_status(
    user_id: int,
    body: UserStatusUpdate,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    """Activate or deactivate a user account. Admin only."""
    target = db.query(User).filter(User.id == user_id).first()
    if not target:
        raise HTTPException(status_code=404, detail="User not found")

    # Prevent admin from deactivating themselves
    if target.id == current_user.id and not body.is_active:
        raise HTTPException(status_code=400, detail="Cannot deactivate your own account.")

    old_status = getattr(target, "is_active", True)
    target.is_active = body.is_active
    db.commit()

    action = "admin_activate_user" if body.is_active else "admin_deactivate_user"
    log_audit(
        db, action=action, user_id=current_user.id, user_email=current_user.email,
        resource_type="user", resource_id=user_id,
        ip_address=request.client.host if request.client else None,
        details={"target_email": target.email, "old_status": old_status, "new_status": body.is_active},
    )

    status_str = "activated" if body.is_active else "deactivated"
    return {"message": f"User {target.email} has been {status_str}"}


# ── AI Settings ──────────────────────────────────────────────────────

@router.get("/settings/ai", response_model=AISettingsOut)
async def get_ai_settings(
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    """Get current AI configuration. Admin only."""
    settings = get_settings()

    log_audit(
        db, action="admin_view_ai_settings", user_id=current_user.id, user_email=current_user.email,
        resource_type="settings",
        ip_address=request.client.host if request.client else None,
    )

    return AISettingsOut(
        ai_provider=settings.ai_provider,
        openai_configured=bool(settings.openai_api_key),
        openai_key_masked=_mask_key(settings.openai_api_key),
        openai_model=settings.openai_model,
        anthropic_configured=bool(settings.anthropic_api_key),
        anthropic_key_masked=_mask_key(settings.anthropic_api_key),
        anthropic_model=settings.anthropic_model,
        embedding_model=settings.embedding_model,
    )


@router.post("/settings/ai")
async def update_ai_settings(
    body: AISettingsUpdate,
    request: Request,
    current_user: User = Depends(require_role("admin")),
    db: Session = Depends(get_db),
):
    """Update AI configuration. Admin only. Persists to .env and takes effect immediately."""
    env_updates = {}
    changes = {}

    if body.ai_provider is not None:
        if body.ai_provider not in VALID_PROVIDERS:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid provider. Must be one of: {', '.join(VALID_PROVIDERS)}",
            )
        env_updates["AI_PROVIDER"] = body.ai_provider
        changes["ai_provider"] = body.ai_provider

    if body.openai_api_key is not None:
        env_updates["OPENAI_API_KEY"] = body.openai_api_key
        changes["openai_api_key"] = "updated" if body.openai_api_key else "cleared"

    if body.openai_model is not None:
        env_updates["OPENAI_MODEL"] = body.openai_model
        changes["openai_model"] = body.openai_model

    if body.anthropic_api_key is not None:
        env_updates["ANTHROPIC_API_KEY"] = body.anthropic_api_key
        changes["anthropic_api_key"] = "updated" if body.anthropic_api_key else "cleared"

    if body.anthropic_model is not None:
        env_updates["ANTHROPIC_MODEL"] = body.anthropic_model
        changes["anthropic_model"] = body.anthropic_model

    if not env_updates:
        raise HTTPException(status_code=400, detail="No settings to update")

    # Persist to .env file and update environment
    update_env_file(env_updates)

    # Reload settings from environment
    settings = reload_settings()

    log_audit(
        db, action="admin_update_ai_settings", user_id=current_user.id, user_email=current_user.email,
        resource_type="settings",
        ip_address=request.client.host if request.client else None,
        details=changes,  # Never logs actual API key values
    )

    return {
        "message": "AI settings updated successfully",
        "ai_provider": settings.ai_provider,
        "ai_available": is_ai_available(),
        "features": {
            "ai_summarization": is_ai_available(),
            "rag_chat": is_ai_available(),
            "document_embedding": True,  # Always available (local sentence transformers)
            "encryption_at_rest": bool(settings.encryption_key),
        },
    }
