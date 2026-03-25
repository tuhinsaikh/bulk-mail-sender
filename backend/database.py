from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker, declarative_base
import os

# Note: The host is localhost here because we are running FastAPI locally
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://user:password@localhost:5432/wedding_app")

engine = create_engine(DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
