from sqlalchemy import Column, Integer, String, Boolean, ForeignKey

from app.database import Base


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True)
    password = Column(String)
    role = Column(String, default="client")  # 'client', 'staff', or 'admin'
    name = Column(String)
    is_active = Column(Boolean, default=True)  # Admins can deactivate accounts
    firm_id = Column(Integer, ForeignKey("firms.id"), nullable=True, index=True)  # Multi-tenancy
