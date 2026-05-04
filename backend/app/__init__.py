# Application factory - builds and configures the FastAPI app
import os
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi import Limiter, _rate_limit_exceeded_handler
from slowapi.util import get_remote_address
from slowapi.errors import RateLimitExceeded

from app.config import get_settings, log_startup_warnings, is_ai_available
from app.database import init_db
from app.middleware.security import SecurityHeadersMiddleware
from app.routes import all_routers

logger = logging.getLogger("client_portal")
logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")


def create_app() -> FastAPI:
    settings = get_settings()

    if not os.path.exists(settings.upload_dir):
        os.makedirs(settings.upload_dir)

    # Rate limiter
    limiter = Limiter(key_func=get_remote_address)

    app = FastAPI(title=settings.app_title)
    app.state.limiter = limiter
    app.add_exception_handler(RateLimitExceeded, _rate_limit_exceeded_handler)

    # CORS
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # Security headers on every response
    app.add_middleware(SecurityHeadersMiddleware)

    # Create tables + seed default firm/admin
    init_db()

    log_startup_warnings()

    # Register all route modules
    for router in all_routers:
        app.include_router(router)

    # Health check with feature flags (re-evaluated on every call for runtime updates)
    @app.get("/api/health")
    def health_check():
        ai_ready = is_ai_available()
        current = get_settings()
        return {
            "status": "ok",
            "message": "Aiola CPA API is running",
            "ai_provider": current.ai_provider,
            "features": {
                "ai_summarization": ai_ready,
                "rag_chat": ai_ready,
                "document_embedding": True,  # Always available (local sentence transformers)
                "encryption_at_rest": bool(current.encryption_key),
            },
        }

    return app
