import asyncio
import time
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.config import ALLOWED_AUDIO, ModelOption, settings
from app.database import get_db
from app.models.feedback import Feedback, ReviewStatus
from app.models.transcription import ProcessingStatus, Transcription
from app.schemas.feedback import FeedbackOut
from app.schemas.transcription import AudioFile, RerunRequest, TranscriptionDetail, TranscriptionSummary
from app.services.audio_service import clean_duration, probe_duration
from app.services.gemini_service import GeminiError, transcribe_audio

router = APIRouter(prefix="/api", tags=["transcriptions"])


# ---------- helpers ----------

def review_status_of(t: Transcription) -> str:
    return t.feedback.review_status if t.feedback else ReviewStatus.PENDING


def to_summary(t: Transcription) -> TranscriptionSummary:
    return TranscriptionSummary(
        **{f: getattr(t, f) for f in TranscriptionSummary.model_fields if hasattr(t, f) and f != "review_status"},
        review_status=review_status_of(t),
        accuracy_rating=t.feedback.accuracy_rating if t.feedback else None,
    )


def to_detail(t: Transcription) -> TranscriptionDetail:
    return TranscriptionDetail(
        **to_summary(t).model_dump(),
        audio_mime_type=t.audio_mime_type,
        audio_size_bytes=t.audio_size_bytes,
        generated_transcript=t.generated_transcript,
        feedback=FeedbackOut.model_validate(t.feedback) if t.feedback else None,
    )


def get_transcription_or_404(db: Session, transcription_id: int) -> Transcription:
    t = db.get(Transcription, transcription_id, options=[selectinload(Transcription.feedback)])
    if t is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Transcription {transcription_id} not found.")
    return t


def resolve_model(key: str) -> ModelOption:
    model = settings.get_model(key)
    if model is None:
        valid = ", ".join(m.key for m in settings.models)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Unknown model '{key}'. Valid options: {valid}.")
    return model


async def save_upload(file: UploadFile) -> tuple[str, str, int]:
    """Validate and store an upload. Returns (stored_name, mime_type, size)."""
    original = file.filename or ""
    ext = Path(original).suffix.lower()
    if ext not in ALLOWED_AUDIO:
        allowed = ", ".join(sorted(e.lstrip(".").upper() for e in ALLOWED_AUDIO))
        raise HTTPException(
            status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, f"Unsupported file type '{ext or 'none'}'. Allowed: {allowed}."
        )
    if file.content_type and not (
        file.content_type.startswith("audio/")
        or file.content_type in ("video/webm", "application/octet-stream")
    ):
        raise HTTPException(status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, f"File does not look like audio ({file.content_type}).")

    stored_name = f"{uuid.uuid4().hex}{ext}"
    dest = settings.upload_dir / stored_name
    size = 0
    try:
        with dest.open("wb") as out:
            while chunk := await file.read(1024 * 1024):
                size += len(chunk)
                if size > settings.max_upload_bytes:
                    raise HTTPException(
                        status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                        f"File is larger than the {settings.max_upload_mb} MB limit.",
                    )
                out.write(chunk)
    except BaseException:
        dest.unlink(missing_ok=True)
        raise
    if size == 0:
        dest.unlink(missing_ok=True)
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "The uploaded file is empty.")
    return stored_name, ALLOWED_AUDIO[ext], size


async def run_transcription(db: Session, t: Transcription, model: ModelOption) -> Transcription:
    """Persist a 'processing' row, call Gemini, then store the result or the error."""
    db.add(t)
    db.commit()

    started = time.perf_counter()
    try:
        text = await transcribe_audio(settings.upload_dir / t.audio_file_path, t.audio_mime_type, model)
    except GeminiError as exc:
        t.processing_status = ProcessingStatus.FAILED
        t.processing_duration = round(time.perf_counter() - started, 3)
        t.error_message = exc.message
        db.commit()
        raise HTTPException(exc.status_code, f"{exc.message} (saved as failed transcription #{t.id})") from exc

    t.generated_transcript = text
    t.processing_status = ProcessingStatus.COMPLETED
    t.processing_duration = round(time.perf_counter() - started, 3)
    db.commit()
    db.refresh(t)
    return t


# ---------- endpoints ----------

@router.post("/transcriptions", response_model=TranscriptionDetail, status_code=status.HTTP_201_CREATED)
async def create_transcription(
    file: UploadFile = File(..., description="Audio file (WAV, MP3, M4A, WEBM, OGG)"),
    model: str = Form(..., description="Model key from GET /api/models"),
    audio_duration: float | None = Form(None, description="Audio length in seconds as measured by the browser (fallback)"),
    db: Session = Depends(get_db),
):
    model_opt = resolve_model(model)
    stored_name, mime, size = await save_upload(file)
    # Prefer ffprobe's measurement; fall back to what the browser reported.
    duration = await asyncio.to_thread(probe_duration, settings.upload_dir / stored_name) or clean_duration(audio_duration)
    t = Transcription(
        audio_filename=file.filename or stored_name,
        audio_file_path=stored_name,
        audio_mime_type=mime,
        audio_size_bytes=size,
        audio_duration=duration,
        model_name=model_opt.label,
        model_identifier=model_opt.identifier,
    )
    return to_detail(await run_transcription(db, t, model_opt))


@router.post(
    "/transcriptions/{transcription_id}/rerun",
    response_model=TranscriptionDetail,
    status_code=status.HTTP_201_CREATED,
    summary="Transcribe the same audio again with another model (used by Model Comparison)",
)
async def rerun_transcription(transcription_id: int, body: RerunRequest, db: Session = Depends(get_db)):
    source = get_transcription_or_404(db, transcription_id)
    model_opt = resolve_model(body.model)
    if not (settings.upload_dir / source.audio_file_path).exists():
        raise HTTPException(status.HTTP_410_GONE, "The original audio file is no longer on disk.")
    t = Transcription(
        audio_filename=source.audio_filename,
        audio_file_path=source.audio_file_path,
        audio_mime_type=source.audio_mime_type,
        audio_size_bytes=source.audio_size_bytes,
        audio_duration=source.audio_duration,
        model_name=model_opt.label,
        model_identifier=model_opt.identifier,
    )
    return to_detail(await run_transcription(db, t, model_opt))


@router.get("/transcriptions", response_model=list[TranscriptionSummary])
def list_transcriptions(
    model: str | None = Query(None, description="Filter by model identifier"),
    review_status: str | None = Query(None, description="pending_review | reviewed | corrected"),
    processing_status: str | None = Query(None, description="processing | completed | failed"),
    audio_file_path: str | None = Query(None, description="Only transcriptions of this stored audio file"),
    db: Session = Depends(get_db),
):
    stmt = select(Transcription).options(selectinload(Transcription.feedback)).outerjoin(Feedback)
    if model:
        stmt = stmt.where(Transcription.model_identifier == model)
    if processing_status:
        stmt = stmt.where(Transcription.processing_status == processing_status)
    if audio_file_path:
        stmt = stmt.where(Transcription.audio_file_path == audio_file_path)
    if review_status == ReviewStatus.PENDING:
        stmt = stmt.where(Feedback.id.is_(None))
    elif review_status:
        stmt = stmt.where(Feedback.review_status == review_status)
    stmt = stmt.order_by(Transcription.created_at.desc(), Transcription.id.desc())
    return [to_summary(t) for t in db.scalars(stmt).all()]


@router.get("/audio-files", response_model=list[AudioFile], summary="Distinct uploaded audio files")
def list_audio_files(db: Session = Depends(get_db)):
    stmt = (
        select(
            Transcription.audio_file_path,
            func.min(Transcription.audio_filename),
            func.min(Transcription.created_at),
            func.count(Transcription.id),
            func.max(Transcription.id),
        )
        .group_by(Transcription.audio_file_path)
        .order_by(func.max(Transcription.id).desc())
    )
    return [
        AudioFile(
            audio_file_path=p, audio_filename=n, first_uploaded_at=c, transcription_count=cnt, latest_transcription_id=i
        )
        for p, n, c, cnt, i in db.execute(stmt).all()
    ]


@router.get("/transcriptions/{transcription_id}", response_model=TranscriptionDetail)
def get_transcription(transcription_id: int, db: Session = Depends(get_db)):
    return to_detail(get_transcription_or_404(db, transcription_id))


@router.get("/transcriptions/{transcription_id}/audio", summary="Stream the original audio file")
def get_audio(transcription_id: int, db: Session = Depends(get_db)):
    t = get_transcription_or_404(db, transcription_id)
    path = settings.upload_dir / t.audio_file_path
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Audio file is missing on disk.")
    return FileResponse(path, media_type=t.audio_mime_type, filename=t.audio_filename)


@router.delete("/transcriptions/{transcription_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_transcription(transcription_id: int, db: Session = Depends(get_db)):
    t = get_transcription_or_404(db, transcription_id)
    audio_path = t.audio_file_path
    db.delete(t)  # feedback is removed via cascade
    db.commit()
    # Remove the audio file only if no other transcription (e.g. a model comparison run) still uses it.
    still_used = db.scalar(select(func.count()).where(Transcription.audio_file_path == audio_path))
    if not still_used:
        (settings.upload_dir / audio_path).unlink(missing_ok=True)
