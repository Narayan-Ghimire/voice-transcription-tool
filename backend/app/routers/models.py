import asyncio

from fastapi import APIRouter, Query

from app.config import settings
from app.schemas.transcription import ModelInfo
from app.services.gemini_service import check_model_availability

router = APIRouter(prefix="/api", tags=["models"])


@router.get("/models", response_model=list[ModelInfo])
async def list_models(verify: bool = Query(True, description="Check each model id against the Gemini API")):
    """Configured transcription models. With verify=true, each identifier is checked live against
    the Gemini API so the UI can flag models that are not available for this API key."""
    if verify:
        results = await asyncio.gather(*(check_model_availability(m) for m in settings.models))
    else:
        results = [(None, None)] * len(settings.models)
    return [
        ModelInfo(key=m.key, label=m.label, identifier=m.identifier, available=avail, status_message=msg)
        for m, (avail, msg) in zip(settings.models, results)
    ]
