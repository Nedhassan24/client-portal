# Audit logging - writes immutable trail entries for compliance

import json
from typing import Optional

from sqlalchemy.orm import Session

from app.models.audit_log import AuditLog


def log_audit(
    db: Session,
    action: str,
    user_id: Optional[int] = None,
    user_email: Optional[str] = None,
    resource_type: Optional[str] = None,
    resource_id: Optional[int] = None,
    ip_address: Optional[str] = None,
    details: Optional[dict] = None,
    firm_id: Optional[int] = None,
) -> None:
    """Write an immutable audit log entry."""
    entry = AuditLog(
        user_id=user_id,
        user_email=user_email,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        ip_address=ip_address,
        details=json.dumps(details) if details else None,
        firm_id=firm_id,
    )
    db.add(entry)
    db.commit()
