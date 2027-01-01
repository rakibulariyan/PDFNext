from fastapi import FastAPI
from fastapi.responses import RedirectResponse
from fastapi.middleware.cors import CORSMiddleware
from app.core.config import settings
from app.api.v1.api import api_router

app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    openapi_url=f"{settings.API_V1_STR}/openapi.json",
    docs_url=f"{settings.API_V1_STR}/docs",
    redoc_url=f"{settings.API_V1_STR}/redoc",
)

# Ensure explicit UTF-8 charset and baseline security headers on API responses
@app.middleware("http")
async def ensure_utf8_charset(request, call_next):
    response = await call_next(request)
    content_type = response.headers.get("content-type", "")
    if content_type == "application/json":
        response.headers["content-type"] = "application/json; charset=utf-8"
    elif content_type.startswith("text/") and "charset=" not in content_type.lower():
        response.headers["content-type"] = f"{content_type}; charset=utf-8"
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


# CORS configuration
if settings.ALLOWED_ORIGINS:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.ALLOWED_ORIGINS,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

# Root redirect to API documentation
@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url=f"{settings.API_V1_STR}/docs")

# Root level health check
@app.get("/health", tags=["Health"])
def root_health():
    return {"status": "ok", "service": settings.PROJECT_NAME}

@app.on_event("startup")
def on_startup():
    import os
    from app.db.base import Base
    from app.db.session import engine, SessionLocal
    import app.models  # noqa: F401
    from app.api.v1.endpoints.plans import ensure_default_plans
    from app.api.v1.endpoints.admin import ensure_default_tools

    # Ensure tables exist in local development
    if settings.ENVIRONMENT == "production":
        import logging as _logging
        _logger = _logging.getLogger("pdfnext.startup")
        if "change-in-production" in settings.SECRET_KEY or "change-in-production" in settings.GUEST_TOKEN_SECRET:
            _logger.error("CRITICAL: Default insecure SECRET_KEY or GUEST_TOKEN_SECRET detected in production!")
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "sqlite":
        from sqlalchemy import inspect, text
        insp = inspect(engine)
        if "jobs" in insp.get_table_names():
            cols = {c["name"] for c in insp.get_columns("jobs")}
            if "engine_used" not in cols:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE jobs ADD COLUMN engine_used VARCHAR(40)"))
        if "users" in insp.get_table_names():
            user_cols = {c["name"] for c in insp.get_columns("users")}
            with engine.begin() as conn:
                if "avatar_url" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN avatar_url VARCHAR(500)"))
                if "preferences" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN preferences JSON"))
                if "last_login_at" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN last_login_at DATETIME"))
                if "deleted_at" not in user_cols:
                    conn.execute(text("ALTER TABLE users ADD COLUMN deleted_at DATETIME"))
        if "user_sessions" in insp.get_table_names():
            sess_cols = {c["name"] for c in insp.get_columns("user_sessions")}
            with engine.begin() as conn:
                if "device_label" not in sess_cols:
                    conn.execute(text("ALTER TABLE user_sessions ADD COLUMN device_label VARCHAR(150)"))
                if "auth_scope" not in sess_cols:
                    conn.execute(text("ALTER TABLE user_sessions ADD COLUMN auth_scope VARCHAR(20) NOT NULL DEFAULT 'user'"))
                if "remember_me" not in sess_cols:
                    conn.execute(text("ALTER TABLE user_sessions ADD COLUMN remember_me BOOLEAN NOT NULL DEFAULT 0"))
                if "last_active_at" not in sess_cols:
                    conn.execute(text("ALTER TABLE user_sessions ADD COLUMN last_active_at DATETIME"))
        if "plans" in insp.get_table_names():
            p_cols = {c["name"] for c in insp.get_columns("plans")}
            with engine.begin() as conn:
                if "description" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN description TEXT"))
                if "monthly_price_minor" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN monthly_price_minor INTEGER"))
                if "quarterly_price_minor" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN quarterly_price_minor INTEGER"))
                if "annual_price_minor" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN annual_price_minor INTEGER"))
                if "features" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN features JSON"))
                if "trial_days" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN trial_days INTEGER NOT NULL DEFAULT 0"))
                if "sort_order" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0"))
                if "is_recommended" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN is_recommended BOOLEAN NOT NULL DEFAULT 0"))
                if "is_public" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN is_public BOOLEAN NOT NULL DEFAULT 1"))
                if "is_archived" not in p_cols:
                    conn.execute(text("ALTER TABLE plans ADD COLUMN is_archived BOOLEAN NOT NULL DEFAULT 0"))
        if "tools" in insp.get_table_names():
            t_cols = {c["name"] for c in insp.get_columns("tools")}
            with engine.begin() as conn:
                if "free_hourly_limit" not in t_cols:
                    conn.execute(text("ALTER TABLE tools ADD COLUMN free_hourly_limit INTEGER NOT NULL DEFAULT 4"))
                if "pro_hourly_limit" not in t_cols:
                    conn.execute(text("ALTER TABLE tools ADD COLUMN pro_hourly_limit INTEGER"))
                if "batch_limit" not in t_cols:
                    conn.execute(text("ALTER TABLE tools ADD COLUMN batch_limit INTEGER NOT NULL DEFAULT 1"))
                if "concurrent_job_limit" not in t_cols:
                    conn.execute(text("ALTER TABLE tools ADD COLUMN concurrent_job_limit INTEGER NOT NULL DEFAULT 2"))
                if "priority" not in t_cols:
                    conn.execute(text("ALTER TABLE tools ADD COLUMN priority INTEGER NOT NULL DEFAULT 0"))

    # Ensure storage root exists
    os.makedirs(settings.STORAGE_ROOT, exist_ok=True)

    # Seed default tools and plans
    db = SessionLocal()
    try:
        ensure_default_plans(db)
        ensure_default_tools(db)
    finally:
        db.close()

# Versioned API routes
app.include_router(api_router, prefix=settings.API_V1_STR)
