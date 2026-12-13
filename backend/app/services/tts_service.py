"""All communication with the ElevenLabs text-to-speech API lives here.

Uses the plain REST API through httpx so no extra SDK is needed.
Docs: https://elevenlabs.io/docs/api-reference/text-to-speech/convert
"""

import time

import httpx

from app.config import settings

API_BASE = "https://api.elevenlabs.io"
VOICES_TTL_SECONDS = 600
# mp3_44100_128 is the best MP3 quality available on the free plan.
OUTPUT_FORMAT = "mp3_44100_128"


class TTSError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


_voices_cache: tuple[float, list[dict]] | None = None

# ElevenLabs' built-in default voices. Used when the API key is not allowed to list voices
# (a restricted key without the "voices_read" permission); speech still works with these IDs.
DEFAULT_VOICES = [
    {"voice_id": "EXAVITQu4vr4xnSDxMaL", "name": "Sarah", "category": "premade", "description": "female, american"},
    {"voice_id": "FGY2WhTYpPnrIDTdsKH5", "name": "Laura", "category": "premade", "description": "female, american"},
    {"voice_id": "Xb7hH8MSUJpSbSDYk0k2", "name": "Alice", "category": "premade", "description": "female, british"},
    {"voice_id": "pFZP5JQG7iQjIQuC4Bku", "name": "Lily", "category": "premade", "description": "female, british"},
    {"voice_id": "JBFqnCBsd6RMkjVDRZzb", "name": "George", "category": "premade", "description": "male, british"},
    {"voice_id": "onwK4e9ZLuTAKqWW03F9", "name": "Daniel", "category": "premade", "description": "male, british"},
    {"voice_id": "IKne3meq5aSn9XLyUdCD", "name": "Charlie", "category": "premade", "description": "male, australian"},
    {"voice_id": "nPczCjzI2devNBz1zQrb", "name": "Brian", "category": "premade", "description": "male, american"},
]


def _is_missing_permission(resp: httpx.Response) -> bool:
    return resp.status_code in (401, 403) and "permission" in resp.text.lower()


def _headers() -> dict[str, str]:
    if not settings.elevenlabs_api_key:
        raise TTSError("ELEVENLABS_API_KEY is not set. Add it to backend/.env and restart the server.", 500)
    return {"xi-api-key": settings.elevenlabs_api_key}


def _describe_error(resp: httpx.Response) -> TTSError:
    try:
        detail = resp.json().get("detail")
        if isinstance(detail, dict):
            detail = detail.get("message") or detail.get("status") or str(detail)
    except ValueError:
        detail = None
    detail = detail or resp.text[:300] or resp.reason_phrase
    code = resp.status_code
    # ElevenLabs reports an exhausted quota as 401, so check for it before the generic auth case.
    if code == 402 or "quota" in str(detail).lower():
        return TTSError(f"ElevenLabs credits used up for this month (free plan limit): {detail}", 429)
    if code in (401, 403) and "permission" in str(detail).lower():
        return TTSError(
            f"{detail} Fix: open elevenlabs.io → Settings → API Keys, edit this key and enable "
            "'Text to Speech' (and 'Voices: Read' to list all your voices), or create a key with no restrictions.",
            400,
        )
    if code == 401:
        return TTSError(f"ElevenLabs rejected the API key or blocked the request: {detail}", 502)
    if code == 429:
        return TTSError(f"ElevenLabs rate limit reached, try again shortly: {detail}", 429)
    if code in (400, 404, 422):
        return TTSError(f"ElevenLabs rejected the request: {detail}", 400)
    return TTSError(f"ElevenLabs API error ({code}): {detail}", 502)


async def list_voices() -> list[dict]:
    """Voices this API key can use (on the free plan: the default/premade voices). Cached 10 min."""
    global _voices_cache
    if _voices_cache and time.monotonic() - _voices_cache[0] < VOICES_TTL_SECONDS:
        return _voices_cache[1]
    try:
        async with httpx.AsyncClient(timeout=20) as client:
            resp = await client.get(f"{API_BASE}/v1/voices", headers=_headers())
    except httpx.HTTPError as exc:
        raise TTSError(f"Could not reach the ElevenLabs API: {exc}", 502) from exc
    if _is_missing_permission(resp):
        # Restricted key: fall back to the built-in voices instead of failing.
        _voices_cache = (time.monotonic(), DEFAULT_VOICES)
        return DEFAULT_VOICES
    if resp.status_code != 200:
        raise _describe_error(resp)

    voices = [
        {
            "voice_id": v["voice_id"],
            "name": v.get("name") or v["voice_id"],
            "category": v.get("category"),
            "description": ", ".join(
                str(val) for key, val in (v.get("labels") or {}).items() if key in ("gender", "accent", "age") and val
            )
            or None,
        }
        for v in resp.json().get("voices", [])
    ]
    voices.sort(key=lambda v: v["name"].lower())
    _voices_cache = (time.monotonic(), voices)
    return voices


async def synthesize(text: str, voice_id: str) -> bytes:
    """Convert text to MP3 audio with the configured ElevenLabs model."""
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            resp = await client.post(
                f"{API_BASE}/v1/text-to-speech/{voice_id}",
                params={"output_format": OUTPUT_FORMAT},
                headers=_headers(),
                json={"text": text, "model_id": settings.elevenlabs_model},
            )
    except httpx.HTTPError as exc:
        raise TTSError(f"Could not reach the ElevenLabs API: {exc}", 502) from exc
    if resp.status_code != 200:
        raise _describe_error(resp)
    if not resp.content:
        raise TTSError("ElevenLabs returned empty audio.", 502)
    return resp.content
