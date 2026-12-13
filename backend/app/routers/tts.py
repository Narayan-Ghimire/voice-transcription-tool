from fastapi import APIRouter, HTTPException, status
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.config import settings
from app.services.tts_service import TTSError, list_voices, synthesize

router = APIRouter(prefix="/api/tts", tags=["text-to-speech"])


class Voice(BaseModel):
    voice_id: str
    name: str
    category: str | None = None
    description: str | None = None


class TTSConfig(BaseModel):
    configured: bool
    model: str
    max_chars: int


class TTSRequest(BaseModel):
    text: str = Field(..., min_length=1)
    voice_id: str = Field(..., min_length=1, pattern=r"^[A-Za-z0-9]+$")


@router.get("/config", response_model=TTSConfig, summary="Whether text-to-speech is set up, and its limits")
def tts_config():
    return TTSConfig(
        configured=bool(settings.elevenlabs_api_key),
        model=settings.elevenlabs_model,
        max_chars=settings.tts_max_chars,
    )


@router.get("/voices", response_model=list[Voice])
async def get_voices():
    try:
        return await list_voices()
    except TTSError as exc:
        raise HTTPException(exc.status_code, exc.message) from exc


@router.post("", summary="Convert text to speech; returns MP3 audio", response_class=Response)
async def text_to_speech(body: TTSRequest):
    text = body.text.strip()
    if not text:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Text is empty.")
    if len(text) > settings.tts_max_chars:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Text is {len(text)} characters; the limit is {settings.tts_max_chars} (TTS_MAX_CHARS) "
            "to protect the free ElevenLabs monthly credits.",
        )
    try:
        audio = await synthesize(text, body.voice_id)
    except TTSError as exc:
        raise HTTPException(exc.status_code, exc.message) from exc
    return Response(content=audio, media_type="audio/mpeg")
