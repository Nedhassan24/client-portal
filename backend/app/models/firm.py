from sqlalchemy import Column, Integer, String, DateTime
from datetime import datetime, timezone

from app.database import Base


class Firm(Base):
    """
    Multi-tenancy: each firm is a separate tenant.
    Currently single-firm (Aiola CPA); the model is here for future scaling.
    All users, documents, and audit logs are scoped to a firm_id.
    """
    __tablename__ = "firms"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)           # "Aiola CPA, PLLC"
    slug = Column(String, unique=True, index=True)  # "aiola-cpa"
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
