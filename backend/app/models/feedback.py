from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database import Base
from app.models.transcription import utcnow


class ReviewStatus:
    PENDING = "pending_review"
    REVIEWED = "reviewed"  # feedback given, transcript accepted as-is
    CORRECTED = "corrected"  # feedback given and the human edited the transcript


class Feedback(Base):
    __tablename__ = "feedback"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    transcription_id: Mapped[int] = mapped_column(
        ForeignKey("transcriptions.id", ondelete="CASCADE"), unique=True, index=True
    )
    quality_rating: Mapped[str] = mapped_column(String(30))
    accuracy_rating: Mapped[int] = mapped_column(Integer)
    corrected_transcript: Mapped[str] = mapped_column(Text)
    error_categories: Mapped[list[str]] = mapped_column(JSON, default=list)
    comments: Mapped[str | None] = mapped_column(Text, nullable=True)
    review_status: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)

    transcription: Mapped["Transcription"] = relationship(back_populates="feedback")  # noqa: F821
