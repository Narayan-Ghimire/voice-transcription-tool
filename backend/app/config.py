"""Application configuration, loaded from environment variables / .env."""

import json
import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

BACKEND_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BACKEND_DIR / ".env")


@dataclass(frozen=True)
class ModelOption:
    """A transcription model shown in the UI.

    `key` is the stable value the frontend sends; `identifier` is the real
    Gemini API model id. Change identifiers here (or via GEMINI_MODELS in .env)
    without touching the frontend.
    """

    key: str
    label: str
    identifier: str


# Default model list. Identifiers verified against the Gemini API docs
# (ai.google.dev/gemini-api/docs/models) in Dec 2026. Availability is still
# checked live against the API at runtime — see services/gemini_service.py.
DEFAULT_MODELS = [
    ModelOption("gemini-3.1-flash-lite", "Gemini 3.1 Flash-Lite", "gemini-3.1-flash-lite"),
    ModelOption("gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite", "gemini-3.5-flash-lite"),
]


def _load_models() -> list[ModelOption]:
    """Allow overriding the model list with a JSON array in GEMINI_MODELS.

    Example:
      GEMINI_MODELS='[{"key":"flash-lite","label":"Gemini 3.5 Flash-Lite","identifier":"gemini-3.5-flash-lite"}]'
    """
    raw = os.getenv("GEMINI_MODELS", "").strip()
    if not raw:
        return DEFAULT_MODELS
    try:
        items = json.loads(raw)
        return [ModelOption(i["key"], i["label"], i["identifier"]) for i in items]
    except (ValueError, KeyError, TypeError) as exc:
        raise RuntimeError(f"GEMINI_MODELS in .env is not valid JSON model list: {exc}") from exc


class Settings:
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "").strip()
    database_url: str = os.getenv("DATABASE_URL", f"sqlite:///{BACKEND_DIR / 'transcriptions.db'}")
    upload_dir: Path = Path(os.getenv("UPLOAD_DIR", str(BACKEND_DIR / "uploads")))
    max_upload_mb: int = int(os.getenv("MAX_UPLOAD_MB", "25"))
    cors_origins: list[str] = [
        o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if o.strip()
    ]
    models: list[ModelOption] = _load_models()

    # Text to speech (ElevenLabs). eleven_flash_v2_5 uses the fewest credits per character,
    # which stretches the free plan's monthly credits the furthest.
    elevenlabs_api_key: str = os.getenv("ELEVENLABS_API_KEY", "").strip()
    elevenlabs_model: str = os.getenv("ELEVENLABS_MODEL", "eleven_flash_v2_5").strip()
    tts_max_chars: int = int(os.getenv("TTS_MAX_CHARS", "1000"))

    @property
    def max_upload_bytes(self) -> int:
        return self.max_upload_mb * 1024 * 1024

    def get_model(self, key: str) -> ModelOption | None:
        return next((m for m in self.models if m.key == key), None)


settings = Settings()
settings.upload_dir.mkdir(parents=True, exist_ok=True)

# Allowed audio formats: extension -> MIME type sent to Gemini.
ALLOWED_AUDIO = {
    ".wav": "audio/wav",
    ".mp3": "audio/mp3",
    ".m4a": "audio/mp4",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
}
