from datetime import datetime

from pydantic import BaseModel, ConfigDict

from app.schemas.feedback import FeedbackOut


class TranscriptionSummary(BaseModel):
    """Row in the history table."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    audio_filename: str
    audio_file_path: str
    audio_duration: float | None  # length of the audio, seconds
    model_name: str
    model_identifier: str
    processing_status: str
    processing_duration: float | None  # time Gemini took, seconds
    error_message: str | None
    created_at: datetime
    review_status: str
    accuracy_rating: int | None


class TranscriptionDetail(TranscriptionSummary):
    audio_mime_type: str
    audio_size_bytes: int
    generated_transcript: str | None
    feedback: FeedbackOut | None


class RerunRequest(BaseModel):
    model: str


class ModelInfo(BaseModel):
    key: str
    label: str
    identifier: str
    available: bool | None  # None = could not check (e.g. no API key)
    status_message: str | None


class AudioFile(BaseModel):
    """A distinct uploaded audio file (several transcriptions may share one)."""

    audio_file_path: str
    audio_filename: str
    first_uploaded_at: datetime
    transcription_count: int
    latest_transcription_id: int
