from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.feedback import Feedback, ReviewStatus
from app.models.transcription import ProcessingStatus, Transcription
from app.routers.transcription import get_transcription_or_404
from app.schemas.feedback import FeedbackIn, FeedbackOut

router = APIRouter(prefix="/api/transcriptions/{transcription_id}/feedback", tags=["feedback"])


def _normalize(text: str) -> str:
    return "\n".join(line.rstrip() for line in text.strip().replace("\r\n", "\n").splitlines())


def _review_status(t: Transcription, corrected: str) -> str:
    if _normalize(corrected) != _normalize(t.generated_transcript or ""):
        return ReviewStatus.CORRECTED
    return ReviewStatus.REVIEWED


def _reviewable(db: Session, transcription_id: int) -> Transcription:
    t = get_transcription_or_404(db, transcription_id)
    if t.processing_status != ProcessingStatus.COMPLETED:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Transcription {transcription_id} is '{t.processing_status}' and cannot be reviewed."
        )
    return t


@router.post("", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def submit_feedback(transcription_id: int, body: FeedbackIn, db: Session = Depends(get_db)):
    t = _reviewable(db, transcription_id)
    if t.feedback is not None:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Feedback already exists for this transcription. Use PUT to update it."
        )
    fb = Feedback(
        transcription_id=t.id,
        **body.model_dump(),
        review_status=_review_status(t, body.corrected_transcript),
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return fb


@router.get("", response_model=FeedbackOut)
def get_feedback(transcription_id: int, db: Session = Depends(get_db)):
    t = get_transcription_or_404(db, transcription_id)
    if t.feedback is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No feedback has been submitted for this transcription yet.")
    return t.feedback


@router.put("", response_model=FeedbackOut)
def update_feedback(transcription_id: int, body: FeedbackIn, db: Session = Depends(get_db)):
    t = _reviewable(db, transcription_id)
    fb = t.feedback
    if fb is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "No feedback to update. Use POST to create it.")
    for field, value in body.model_dump().items():
        setattr(fb, field, value)
    fb.review_status = _review_status(t, body.corrected_transcript)
    db.commit()
    db.refresh(fb)
    return fb
