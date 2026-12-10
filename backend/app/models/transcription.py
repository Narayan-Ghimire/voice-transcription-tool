from datetime import datetime, timezone

from sqlalchemy import DateTime, Float, Integer, String, Text, event, inspect
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class ProcessingStatus:
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"


class Transcription(Base):
    __tablename__ = "transcriptions"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    audio_filename: Mapped[str] = mapped_column(String(255))
    audio_file_path: Mapped[str] = mapped_column(String(500))  # stored file name inside UPLOAD_DIR
    audio_mime_type: Mapped[str] = mapped_column(String(100))
    audio_size_bytes: Mapped[int] = mapped_column(Integer)
    audio_duration: Mapped[float | None] = mapped_column(Float, nullable=True)  # seconds of audio
    model_name: Mapped[str] = mapped_column(String(100))  # UI label, e.g. "Gemini 3.5 Flash-Lite"
    model_identifier: Mapped[str] = mapped_column(String(100))  # API id, e.g. "gemini-3.5-flash-lite"
    generated_transcript: Mapped[str | None] = mapped_column(Text, nullable=True)
    processing_status: Mapped[str] = mapped_column(String(20), default=ProcessingStatus.PROCESSING)
    processing_duration: Mapped[float | None] = mapped_column(Float, nullable=True)  # seconds
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    feedback: Mapped["Feedback | None"] = relationship(  # noqa: F821
        back_populates="transcription", cascade="all, delete-orphan", passive_deletes=True, uselist=False
    )


@event.listens_for(Transcription, "before_update")
def _protect_original_transcript(_mapper, _conn, target: Transcription) -> None:
    """The AI-generated transcript is immutable once it has been written."""
    hist = inspect(target).attrs.generated_transcript.history
    if hist.has_changes() and hist.deleted and hist.deleted[0] is not None:
        raise ValueError("The original AI-generated transcript cannot be modified.")
