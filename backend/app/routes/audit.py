# Audit log route: staff/admin-only access to the immutable audit trail

import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request, Query
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.user import User
from app.models.audit_log import AuditLog
from app.services.auth import require_role

router = APIRouter(prefix="/api", tags=["audit"])


@router.get("/audit-log")
async def get_audit_log(
    request: Request,
    page: int = Query(1, ge=1),
    per_page: int = Query(50, ge=1, le=200),
    action_filter: Optional[str] = Query(None),
    current_user: User = Depends(require_role("staff")),
    db: Session = Depends(get_db),
):
    """Retrieve audit log entries. Staff/admin only."""
    query = db.query(AuditLog).order_by(desc(AuditLog.timestamp))

    if action_filter:
        query = query.filter(AuditLog.action == action_filter)

    total = query.count()
    entries = query.offset((page - 1) * per_page).limit(per_page).all()

    return {
        "total": total,
        "page": page,
        "per_page": per_page,
        "entries": [
            {
                "id": e.id,
                "timestamp": e.timestamp,
                "user_id": e.user_id,
                "user_email": e.user_email,
                "action": e.action,
                "resource_type": e.resource_type,
                "resource_id": e.resource_id,
                "ip_address": e.ip_address,
                "details": json.loads(e.details) if e.details else None,
            }
            for e in entries
        ],
    }
