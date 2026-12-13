from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.database import init_db
from app.routers import dashboard, feedback, models, transcription, tts


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="Voice Transcription & Human Feedback",
    description="Local tool for transcribing audio with Gemini models and auditing the output.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(transcription.router)
app.include_router(feedback.router)
app.include_router(dashboard.router)
app.include_router(models.router)
app.include_router(tts.router)


@app.get("/api/health", tags=["health"])
def health():
    return {
        "status": "ok",
        "gemini_api_key_configured": bool(settings.gemini_api_key),
        "elevenlabs_api_key_configured": bool(settings.elevenlabs_api_key),
    }
