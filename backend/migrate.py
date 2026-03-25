from database import engine
from sqlalchemy import text

try:
    with engine.begin() as conn:
        conn.execute(text("ALTER TABLE templates ADD COLUMN name VARCHAR DEFAULT 'Untitled Template'"))
        print("Migration successful")
except Exception as e:
    print("Migration failed:", e)
