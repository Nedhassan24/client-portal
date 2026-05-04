from sqlalchemy import Column, Integer, String, DateTime, Text, ForeignKey
from datetime import datetime, timezone

from app.database import Base


class AuditLog(Base):
    """Immutable audit trail for compliance (IRC §7216 awareness)."""
    __tablename__ = "audit_log"

    id = Column(Integer, primary_key=True, index=True)
    timestamp = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    user_id = Column(Integer, nullable=True)
    user_email = Column(String, nullable=True)
    action = Column(String)  # login, register, upload, download, summarize, chat, view_documents
    resource_type = Column(String, nullable=True)  # document, user, etc.
    resource_id = Column(Integer, nullable=True)
    ip_address = Column(String, nullable=True)
    details = Column(Text, nullable=True)  # JSON string with extra context
    firm_id = Column(Integer, ForeignKey("firms.id"), nullable=True, index=True)  # Multi-tenancy
