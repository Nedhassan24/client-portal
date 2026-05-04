# Database setup: engine, session, Base, and seed logic
import logging

from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, Session, DeclarativeBase

from app.config import get_settings

settings = get_settings()
logger = logging.getLogger("client_portal")

_is_sqlite = settings.database_url.startswith("sqlite")
_connect_args = {"check_same_thread": False} if _is_sqlite else {}

engine = create_engine(settings.database_url, connect_args=_connect_args)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def _seed_default_firm(db: Session) -> int:
    from app.models.firm import Firm

    firm = db.query(Firm).filter(Firm.slug == "client-firm").first()
    if firm:
        return firm.id

    firm = Firm(name="Client Firm", slug="client-firm")
    db.add(firm)
    db.commit()
    db.refresh(firm)
    logger.info(f"Seeded default firm: {firm.name} (id={firm.id})")
    return firm.id


def _seed_admin(db: Session, default_firm_id: int):
    from app.models.user import User
    from app.services.auth import get_password_hash

    if not settings.admin_email or not settings.admin_password:
        return

    existing = db.query(User).filter(User.email == settings.admin_email.lower().strip()).first()
    if existing:
        return

    admin = User(
        email=settings.admin_email.lower().strip(),
        password=get_password_hash(settings.admin_password),
        name=settings.admin_name,
        role="admin",
        is_active=True,
        firm_id=default_firm_id,
    )
    db.add(admin)
    db.commit()
    logger.info(f"Seeded admin user: {settings.admin_email} (firm_id={default_firm_id})")


def init_db():
    from app.models import Firm, User, Document, AuditLog  # noqa: F401

    Base.metadata.create_all(bind=engine)

    db = SessionLocal()
    try:
        default_firm_id = _seed_default_firm(db)
        _seed_admin(db, default_firm_id)
    finally:
        db.close()
