from sqlalchemy import Column, Integer, String, DateTime, ForeignKey, Text
from datetime import datetime, timezone

from app.database import Base


class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String)
    original_name = Column(String)
    mime_type = Column(String)
    size = Column(Integer)
    status = Column(String, default="uploaded")
    summary = Column(Text, nullable=True)
    upload_date = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    user_id = Column(Integer, ForeignKey("users.id"))
    # --- Intake form fields ---
    tax_year = Column(String, nullable=True)
    category = Column(String, nullable=True)
    notes = Column(Text, nullable=True)
    encrypted = Column(Integer, default=0)  # 1 if file is encrypted at rest
    firm_id = Column(Integer, ForeignKey("firms.id"), nullable=True, index=True)  # Multi-tenancy
