from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from app.core.config import settings

# Engine setup supporting both PostgreSQL and local SQLite
is_sqlite = settings.DATABASE_URL.startswith("sqlite")
engine_kwargs = {"pool_pre_ping": True} if not is_sqlite else {"connect_args": {"check_same_thread": False}}
if not is_sqlite:
    engine_kwargs.update({"pool_size": 5, "max_overflow": 10})

engine = create_engine(
    settings.DATABASE_URL,
    **engine_kwargs
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
