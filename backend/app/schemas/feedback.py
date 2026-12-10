from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator

QualityRating = Literal["excellent", "good", "average", "poor", "completely_incorrect"]
ErrorCategory = Literal[
    "missing_words",
    "incorrect_words",
    "extra_words",
    "incorrect_punctuation",
    "incorrect_speaker_attribution",
    "language_detection_issue",
    "formatting_issue",
    "other",
]


class FeedbackIn(BaseModel):
    quality_rating: QualityRating
    accuracy_rating: int = Field(ge=1, le=5)
    corrected_transcript: str = Field(max_length=200_000)
    error_categories: list[ErrorCategory] = Field(default_factory=list)
    comments: str | None = Field(default=None, max_length=10_000)

    @field_validator("error_categories")
    @classmethod
    def dedupe(cls, v: list[str]) -> list[str]:
        return list(dict.fromkeys(v))


class FeedbackOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    transcription_id: int
    quality_rating: str
    accuracy_rating: int
    corrected_transcript: str
    error_categories: list[str]
    comments: str | None
    review_status: str
    created_at: datetime
    updated_at: datetime
