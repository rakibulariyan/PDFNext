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
    Base.metadata.create_all(bind=engine)
    if engine.dialect.name == "sqlite":
        from sqlalchemy import inspect, text
        insp = inspect(engine)
        if "jobs" in insp.get_table_names():
            cols = {c["name"] for c in insp.get_columns("jobs")}
            if "engine_used" not in cols:
                with engine.begin() as conn:
                    conn.execute(text("ALTER TABLE jobs ADD COLUMN engine_used VARCHAR(40)"))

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
