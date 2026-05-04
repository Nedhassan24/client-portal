from .auth import router as auth_router
from .documents import router as documents_router
from .chat import router as chat_router
from .audit import router as audit_router
from .admin import router as admin_router

all_routers = [auth_router, documents_router, chat_router, audit_router, admin_router]
