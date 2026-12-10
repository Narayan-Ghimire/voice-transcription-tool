from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import case, func, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models.feedback import Feedback, ReviewStatus
from app.models.transcription import ProcessingStatus, Transcription

router = APIRouter(prefix="/api/dashboard", tags=["dashboard"])


class DashboardStats(BaseModel):
    total_transcriptions: int
    completed_transcriptions: int
    failed_transcriptions: int
    reviewed_transcriptions: int  # has feedback (reviewed or corrected)
    corrected_transcriptions: int
    pending_reviews: int  # completed but no feedback yet
    average_accuracy_rating: float | None


class ModelStats(BaseModel):
    model_name: str
    model_identifier: str
    total: int
    completed: int
    failed: int
    reviewed: int
    corrected: int
    average_accuracy_rating: float | None
    average_processing_duration: float | None


def _round(v):
    return round(float(v), 2) if v is not None else None


@router.get("/stats", response_model=DashboardStats)
def stats(db: Session = Depends(get_db)):
    completed = Transcription.processing_status == ProcessingStatus.COMPLETED
    row = db.execute(
        select(
            func.count(Transcription.id),
            func.count(case((completed, 1))),
            func.count(case((Transcription.processing_status == ProcessingStatus.FAILED, 1))),
            func.count(Feedback.id),
            func.count(case((Feedback.review_status == ReviewStatus.CORRECTED, 1))),
            func.count(case((completed & Feedback.id.is_(None), 1))),
            func.avg(Feedback.accuracy_rating),
        ).select_from(Transcription).outerjoin(Feedback)
    ).one()
    return DashboardStats(
        total_transcriptions=row[0],
        completed_transcriptions=row[1],
        failed_transcriptions=row[2],
        reviewed_transcriptions=row[3],
        corrected_transcriptions=row[4],
        pending_reviews=row[5],
        average_accuracy_rating=_round(row[6]),
    )


@router.get("/models", response_model=list[ModelStats])
def model_stats(db: Session = Depends(get_db)):
    completed = Transcription.processing_status == ProcessingStatus.COMPLETED
    rows = db.execute(
        select(
            func.min(Transcription.model_name),
            Transcription.model_identifier,
            func.count(Transcription.id),
            func.count(case((completed, 1))),
            func.count(case((Transcription.processing_status == ProcessingStatus.FAILED, 1))),
            func.count(Feedback.id),
            func.count(case((Feedback.review_status == ReviewStatus.CORRECTED, 1))),
            func.avg(Feedback.accuracy_rating),
            func.avg(case((completed, Transcription.processing_duration))),
        )
        .select_from(Transcription)
        .outerjoin(Feedback)
        .group_by(Transcription.model_identifier)
        .order_by(Transcription.model_identifier)
    ).all()
    return [
        ModelStats(
            model_name=r[0],
            model_identifier=r[1],
            total=r[2],
            completed=r[3],
            failed=r[4],
            reviewed=r[5],
            corrected=r[6],
            average_accuracy_rating=_round(r[7]),
            average_processing_duration=_round(r[8]),
        )
        for r in rows
    ]
