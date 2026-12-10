from sqlalchemy import create_engine, event
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

engine = create_engine(settings.database_url, connect_args={"check_same_thread": False})


@event.listens_for(engine, "connect")
def _enable_sqlite_foreign_keys(dbapi_conn, _record):
    cursor = dbapi_conn.cursor()
    cursor.execute("PRAGMA foreign_keys=ON")
    cursor.close()


SessionLocal = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> None:
    from app.models import feedback, transcription  # noqa: F401  (register tables)

    Base.metadata.create_all(bind=engine)
    _migrate()


def _migrate() -> None:
    """Small in-place upgrades for databases created by older versions of the app."""
    from sqlalchemy import inspect, select, text

    from app.models.transcription import Transcription
    from app.services.audio_service import probe_duration

    columns = {c["name"] for c in inspect(engine).get_columns("transcriptions")}
    if "audio_duration" not in columns:
        with engine.begin() as conn:
            conn.execute(text("ALTER TABLE transcriptions ADD COLUMN audio_duration FLOAT"))

    # Backfill missing audio durations (needs ffprobe; silently skipped otherwise).
    with SessionLocal() as db:
        missing = db.execute(
            select(Transcription.audio_file_path).where(Transcription.audio_duration.is_(None)).distinct()
        ).scalars().all()
        for path in missing:
            duration = probe_duration(settings.upload_dir / path)
            if duration is not None:
                db.execute(
                    Transcription.__table__.update()
                    .where(Transcription.audio_file_path == path, Transcription.audio_duration.is_(None))
                    .values(audio_duration=duration)
                )
        db.commit()
