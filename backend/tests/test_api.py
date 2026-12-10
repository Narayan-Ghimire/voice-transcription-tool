"""End-to-end API tests with the Gemini call stubbed out (no API key or network needed).

Run from backend/:  python -m pytest -q
"""

import os
import tempfile

_tmp = tempfile.mkdtemp()
os.environ["DATABASE_URL"] = f"sqlite:///{_tmp}/test.db"
os.environ["UPLOAD_DIR"] = f"{_tmp}/uploads"
os.environ["GEMINI_API_KEY"] = ""

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402
from app.routers import transcription as transcription_router  # noqa: E402
from app.services.gemini_service import GeminiError  # noqa: E402

ORIGINAL = "Hello world, this is a test."
WAV = b"RIFF" + b"\x00" * 64


# Model keys the fake Gemini treats as unavailable (set per test).
UNAVAILABLE: set[str] = set()


@pytest.fixture()
def client(monkeypatch):
    UNAVAILABLE.clear()

    async def fake_transcribe(path, mime, model):
        if model.key in UNAVAILABLE:
            raise GeminiError(f"Model '{model.label}' ({model.identifier}) is not available for this API key: 404", 400)
        return ORIGINAL

    monkeypatch.setattr(transcription_router, "transcribe_audio", fake_transcribe)
    with TestClient(app) as c:
        yield c


def upload(client, model="gemini-3.1-flash-lite", name="clip.wav", data=WAV, ctype="audio/wav"):
    return client.post("/api/transcriptions", files={"file": (name, data, ctype)}, data={"model": model})


def feedback_body(**over):
    body = {
        "quality_rating": "good",
        "accuracy_rating": 4,
        "corrected_transcript": "Hello world, this is the test.",
        "error_categories": ["incorrect_words"],
        "comments": "One word wrong.",
    }
    body.update(over)
    return body


def test_models_listed_without_key(client):
    r = client.get("/api/models")
    assert r.status_code == 200
    keys = [m["key"] for m in r.json()]
    assert keys == ["gemini-3.1-flash-lite", "gemini-3.5-flash-lite"]
    assert all(m["available"] is None for m in r.json())


def test_upload_validation(client):
    assert upload(client, name="notes.txt", ctype="text/plain").status_code == 415
    assert upload(client, model="gpt-4").status_code == 400
    assert upload(client, data=b"").status_code == 400
    assert client.post("/api/transcriptions", data={"model": "gemini-3.1-flash-lite"}).status_code == 422


def test_full_feedback_flow_keeps_original(client):
    r = upload(client)
    assert r.status_code == 201, r.text
    t = r.json()
    assert t["generated_transcript"] == ORIGINAL
    assert t["processing_status"] == "completed"
    assert t["review_status"] == "pending_review"
    assert t["processing_duration"] is not None
    tid = t["id"]

    assert client.get(f"/api/transcriptions/{tid}/feedback").status_code == 404
    assert client.get(f"/api/transcriptions/{tid}/audio").content == WAV

    # Invalid feedback
    assert client.post(f"/api/transcriptions/{tid}/feedback", json=feedback_body(accuracy_rating=6)).status_code == 422
    assert client.post(f"/api/transcriptions/{tid}/feedback", json=feedback_body(quality_rating="meh")).status_code == 422
    assert client.post(f"/api/transcriptions/{tid}/feedback", json=feedback_body(error_categories=["x"])).status_code == 422

    # Create: corrected text differs -> "corrected"
    r = client.post(f"/api/transcriptions/{tid}/feedback", json=feedback_body())
    assert r.status_code == 201, r.text
    assert r.json()["review_status"] == "corrected"
    assert client.post(f"/api/transcriptions/{tid}/feedback", json=feedback_body()).status_code == 409

    detail = client.get(f"/api/transcriptions/{tid}").json()
    assert detail["generated_transcript"] == ORIGINAL  # original untouched
    assert detail["feedback"]["corrected_transcript"] == "Hello world, this is the test."

    # Update: accept AI text as-is -> "reviewed"
    r = client.put(f"/api/transcriptions/{tid}/feedback", json=feedback_body(corrected_transcript=ORIGINAL, accuracy_rating=5))
    assert r.status_code == 200
    assert r.json()["review_status"] == "reviewed"
    assert client.get(f"/api/transcriptions/{tid}").json()["generated_transcript"] == ORIGINAL

    assert client.get("/api/transcriptions", params={"review_status": "reviewed"}).json()[0]["id"] == tid
    assert client.get("/api/transcriptions", params={"review_status": "pending_review"}).json() == []


def test_audio_duration_falls_back_to_browser_value(client):
    # The fake WAV can't be probed by ffprobe, so the browser-reported value is used.
    r = client.post(
        "/api/transcriptions",
        files={"file": ("clip.wav", WAV, "audio/wav")},
        data={"model": "gemini-3.1-flash-lite", "audio_duration": "12.5"},
    )
    assert r.status_code == 201
    t = r.json()
    assert t["audio_duration"] == 12.5
    # Re-running on another model keeps the same audio duration; the list exposes it too.
    rerun = client.post(f"/api/transcriptions/{t['id']}/rerun", json={"model": "gemini-3.5-flash-lite"}).json()
    assert rerun["audio_duration"] == 12.5
    row = next(x for x in client.get("/api/transcriptions").json() if x["id"] == t["id"])
    assert row["audio_duration"] == 12.5
    # Nonsense values (Infinity / negative) are ignored rather than stored.
    bad = client.post(
        "/api/transcriptions",
        files={"file": ("clip.wav", WAV, "audio/wav")},
        data={"model": "gemini-3.1-flash-lite", "audio_duration": "-3"},
    ).json()
    assert bad["audio_duration"] is None


def test_original_transcript_is_immutable_at_orm_level(client):
    from app.database import SessionLocal
    from app.models.transcription import Transcription

    tid = upload(client).json()["id"]
    with SessionLocal() as db:
        t = db.get(Transcription, tid)
        t.generated_transcript = "tampered"
        with pytest.raises(ValueError):
            db.commit()


def test_unavailable_model_reports_clear_error(client):
    UNAVAILABLE.add("gemini-3.5-flash-lite")
    r = upload(client, model="gemini-3.5-flash-lite")
    assert r.status_code == 400
    assert "not available" in r.json()["detail"]
    failed = client.get("/api/transcriptions", params={"processing_status": "failed"}).json()
    assert failed and failed[0]["model_identifier"] == "gemini-3.5-flash-lite"
    # failed transcriptions can't be reviewed
    assert client.post(f"/api/transcriptions/{failed[0]['id']}/feedback", json=feedback_body()).status_code == 409


def test_rerun_comparison_dashboard_and_delete(client):
    first = upload(client, name="compare.mp3", ctype="audio/mpeg").json()
    r = client.post(f"/api/transcriptions/{first['id']}/rerun", json={"model": "gemini-3.5-flash-lite"})
    assert r.status_code == 201
    second = r.json()
    assert second["audio_file_path"] == first["audio_file_path"]
    assert second["model_identifier"] == "gemini-3.5-flash-lite"

    same_audio = client.get("/api/transcriptions", params={"audio_file_path": first["audio_file_path"]}).json()
    assert {t["id"] for t in same_audio} == {first["id"], second["id"]}
    assert any(a["audio_file_path"] == first["audio_file_path"] and a["transcription_count"] == 2
               for a in client.get("/api/audio-files").json())

    client.post(f"/api/transcriptions/{second['id']}/feedback", json=feedback_body(accuracy_rating=3))
    stats = client.get("/api/dashboard/stats").json()
    assert stats["total_transcriptions"] >= 2
    assert stats["reviewed_transcriptions"] >= 1
    assert stats["average_accuracy_rating"] is not None
    per_model = {m["model_identifier"]: m for m in client.get("/api/dashboard/models").json()}
    assert per_model["gemini-3.5-flash-lite"]["reviewed"] >= 1

    # Deleting one transcription keeps the shared audio file; deleting the last removes it.
    from app.config import settings
    audio = settings.upload_dir / first["audio_file_path"]
    assert client.delete(f"/api/transcriptions/{second['id']}").status_code == 204
    assert client.get(f"/api/transcriptions/{second['id']}").status_code == 404
    assert client.get(f"/api/transcriptions/{second['id']}/feedback").status_code == 404
    assert audio.exists()
    assert client.delete(f"/api/transcriptions/{first['id']}").status_code == 204
    assert not audio.exists()
    assert client.delete(f"/api/transcriptions/{first['id']}").status_code == 404
