"""Text-to-speech API tests with the ElevenLabs calls stubbed out (no key or network needed)."""

import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ.setdefault("DATABASE_URL", f"sqlite:///{_tmp}/test.db")
os.environ.setdefault("UPLOAD_DIR", f"{_tmp}/uploads")

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.config import settings  # noqa: E402
from app.main import app  # noqa: E402
from app.routers import tts as tts_router  # noqa: E402
from app.services.tts_service import TTSError  # noqa: E402

MP3 = b"ID3fake-mp3-bytes"


@pytest.fixture()
def client(monkeypatch):
    monkeypatch.setattr(settings, "elevenlabs_api_key", "test-key")
    monkeypatch.setattr(settings, "tts_max_chars", 50)

    async def fake_voices():
        return [{"voice_id": "abc123", "name": "Test Voice", "category": "premade", "description": "female"}]

    async def fake_synth(text, voice_id):
        if voice_id == "quota":
            raise TTSError("ElevenLabs credits used up for this month (free plan limit): quota_exceeded", 429)
        return MP3

    monkeypatch.setattr(tts_router, "list_voices", fake_voices)
    monkeypatch.setattr(tts_router, "synthesize", fake_synth)
    with TestClient(app) as c:
        yield c


def test_config(client):
    r = client.get("/api/tts/config")
    assert r.status_code == 200
    assert r.json() == {"configured": True, "model": settings.elevenlabs_model, "max_chars": 50}


def test_config_default_model_is_flash():
    assert settings.elevenlabs_model == os.getenv("ELEVENLABS_MODEL", "eleven_flash_v2_5")


def test_voices(client):
    r = client.get("/api/tts/voices")
    assert r.status_code == 200
    assert r.json()[0]["voice_id"] == "abc123"


def test_synthesize_returns_mp3(client):
    r = client.post("/api/tts", json={"text": "Hello there", "voice_id": "abc123"})
    assert r.status_code == 200
    assert r.headers["content-type"] == "audio/mpeg"
    assert r.content == MP3


def test_text_too_long(client):
    r = client.post("/api/tts", json={"text": "x" * 51, "voice_id": "abc123"})
    assert r.status_code == 400
    assert "limit is 50" in r.json()["detail"]


def test_blank_text_rejected(client):
    r = client.post("/api/tts", json={"text": "   ", "voice_id": "abc123"})
    assert r.status_code == 400


def test_bad_voice_id_rejected(client):
    r = client.post("/api/tts", json={"text": "hi", "voice_id": "../etc"})
    assert r.status_code == 422


def test_quota_error_passed_through(client):
    r = client.post("/api/tts", json={"text": "hi", "voice_id": "quota"})
    assert r.status_code == 429
    assert "free plan" in r.json()["detail"]


def test_voices_fall_back_when_key_lacks_permission(monkeypatch):
    """A restricted key without voices_read still gets a usable voice list."""
    import asyncio

    import httpx

    from app.services import tts_service

    class FakeClient:
        def __init__(self, *a, **kw):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *a):
            return False

        async def get(self, *a, **kw):
            return httpx.Response(
                401,
                json={"detail": {"status": "missing_permissions",
                                 "message": "The API key you used is missing the permission voices_read to execute this operation."}},
            )

    monkeypatch.setattr(settings, "elevenlabs_api_key", "test-key")
    monkeypatch.setattr(tts_service, "_voices_cache", None)
    monkeypatch.setattr(tts_service.httpx, "AsyncClient", FakeClient)
    voices = asyncio.run(tts_service.list_voices())
    assert voices == tts_service.DEFAULT_VOICES


def test_missing_tts_permission_message():
    import httpx

    from app.services import tts_service

    err = tts_service._describe_error(httpx.Response(
        401, json={"detail": {"status": "missing_permissions",
                              "message": "The API key you used is missing the permission text_to_speech to execute this operation."}}))
    assert err.status_code == 400
    assert "API Keys" in err.message
