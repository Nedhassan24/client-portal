# Auth routes: register and login

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session
from slowapi import Limiter
from slowapi.util import get_remote_address

from app.config import get_settings
from app.database import get_db
from app.models.user import User
from app.models.firm import Firm
from app.schemas.auth import UserLogin, UserRegister
from app.services.auth import verify_password, get_password_hash, create_access_token
from app.services.audit import log_audit

settings = get_settings()
limiter = Limiter(key_func=get_remote_address)

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register")
@limiter.limit(settings.rate_limit_auth)
def register(request: Request, user_data: UserRegister, db: Session = Depends(get_db)):
    db_user = db.query(User).filter(User.email == user_data.email).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    # Self-registration is always as 'client'.
    # Staff/admin roles can only be assigned by an admin via /api/admin/users/{id}/role.
    role = "client"

    hashed_pwd = get_password_hash(user_data.password)
    # Assign to the default firm (first firm in the database)
    default_firm = db.query(Firm).first()
    firm_id = default_firm.id if default_firm else None

    new_user = User(
        email=user_data.email,
        password=hashed_pwd,
        name=user_data.name,
        role=role,
        is_active=True,
        firm_id=firm_id,
    )
    db.add(new_user)
    db.commit()
    db.refresh(new_user)

    log_audit(
        db, action="register", user_id=new_user.id, user_email=new_user.email,
        resource_type="user", ip_address=request.client.host if request.client else None,
        details={"role": role},
    )

    return {"message": "User created"}


@router.post("/login")
@limiter.limit(settings.rate_limit_auth)
def login(request: Request, login_data: UserLogin, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == login_data.email.lower().strip()).first()
    if not user or not verify_password(login_data.password, user.password):
        # Log failed attempt
        log_audit(
            db, action="login_failed", user_email=login_data.email,
            ip_address=request.client.host if request.client else None,
            details={"reason": "invalid_credentials"},
        )
        raise HTTPException(status_code=400, detail="Incorrect email or password")

    # Check if account is active
    if not getattr(user, "is_active", True):
        raise HTTPException(status_code=403, detail="Account has been deactivated. Contact your administrator.")

    access_token = create_access_token(data={"sub": user.email, "role": user.role, "id": user.id})

    log_audit(
        db, action="login", user_id=user.id, user_email=user.email,
        ip_address=request.client.host if request.client else None,
    )

    return {
        "token": access_token,
        "user": {"id": user.id, "email": user.email, "role": user.role, "name": user.name},
    }
