"""All communication with the Gemini API lives here."""

import time
from pathlib import Path

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import ModelOption, settings

TRANSCRIPTION_PROMPT = """You are a professional transcriptionist. Produce a verbatim transcript of the attached audio.

Rules:
- Transcribe exactly what is spoken, word for word. Do not summarize, paraphrase, shorten, or "clean up" the speech.
- Keep the original language(s) of the speaker. Do NOT translate. If speakers switch languages, transcribe each part in the language spoken.
- Never invent or guess words that are not audible.
- Mark portions you cannot make out as [unintelligible]. If you can partially hear a word, write your best guess followed by [?].
- Use punctuation and sentence breaks that reflect the speech's meaning and pauses.
- If there are multiple speakers, start each speaker turn on a new line labelled "Speaker 1:", "Speaker 2:", etc. If there is one speaker, do not add labels.
- Do not describe background sounds unless they interrupt the speech, in which case use a short bracketed note such as [laughter] or [crosstalk].
- If the audio contains no speech, return exactly: [no speech detected]

Return only the transcript text, with no preamble, headings, or commentary."""

# Gemini inline requests are limited to ~20 MB in total; larger files go through the Files API.
INLINE_LIMIT_BYTES = 18 * 1024 * 1024
AVAILABILITY_TTL_SECONDS = 600


class GeminiError(Exception):
    def __init__(self, message: str, status_code: int = 502):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


_client: genai.Client | None = None
_availability_cache: dict[str, tuple[float, bool, str | None]] = {}
# Models that exist in models.list/get but were refused at generation time (e.g. "no longer
# available to new users"). Remembered until the server restarts, so the UI can disable them.
_rejected_models: dict[str, str] = {}


def _get_client() -> genai.Client:
    global _client
    if not settings.gemini_api_key:
        raise GeminiError("GEMINI_API_KEY is not set. Add it to backend/.env and restart the server.", 500)
    if _client is None:
        _client = genai.Client(api_key=settings.gemini_api_key)
    return _client


def _describe_api_error(exc: genai_errors.APIError, model: ModelOption) -> GeminiError:
    code = getattr(exc, "code", None)
    detail = getattr(exc, "message", None) or str(exc)
    if code == 404:
        _rejected_models[model.identifier] = detail
        return GeminiError(
            f"Model '{model.label}' ({model.identifier}) is not available for this API key: {detail}", 400
        )
    if code in (401, 403):
        return GeminiError(f"Gemini rejected the API key or permission was denied: {detail}", 502)
    if code == 429:
        return GeminiError(f"Gemini rate limit or quota exceeded for {model.identifier}: {detail}", 429)
    if code == 400:
        return GeminiError(f"Gemini rejected the request (bad audio or unsupported format?): {detail}", 400)
    return GeminiError(f"Gemini API error ({code}) for {model.identifier}: {detail}", 502)


async def check_model_availability(model: ModelOption) -> tuple[bool | None, str | None]:
    """Ask the Gemini API whether a model identifier exists. Cached for 10 minutes.

    Note: models.get only proves the id exists. Some listed models still refuse
    generate_content for newer API keys; those are caught on first use and
    recorded in _rejected_models.
    """
    if not settings.gemini_api_key:
        return None, "Cannot verify: GEMINI_API_KEY is not set."

    if model.identifier in _rejected_models:
        return False, f"Rejected by Gemini for this API key: {_rejected_models[model.identifier]}"

    cached = _availability_cache.get(model.identifier)
    if cached and time.monotonic() - cached[0] < AVAILABILITY_TTL_SECONDS:
        return cached[1], cached[2]

    try:
        await _get_client().aio.models.get(model=model.identifier)
        result: tuple[bool | None, str | None] = (True, None)
    except genai_errors.APIError as exc:
        if getattr(exc, "code", None) == 404:
            result = (False, f"'{model.identifier}' was not found in the Gemini API.")
        else:
            # Don't cache transient errors (network, auth, quota).
            return None, f"Could not verify: {getattr(exc, 'message', None) or exc}"
    except Exception as exc:  # network errors etc.
        return None, f"Could not verify: {exc}"

    _availability_cache[model.identifier] = (time.monotonic(), result[0], result[1])
    return result


async def transcribe_audio(audio_path: Path, mime_type: str, model: ModelOption) -> str:
    """Send audio to the selected Gemini model and return the verbatim transcript.

    Never falls back to a different model: errors are raised to the caller.
    """
    client = _get_client()
    uploaded = None
    try:
        size = audio_path.stat().st_size
        if size <= INLINE_LIMIT_BYTES:
            audio_part = types.Part.from_bytes(data=audio_path.read_bytes(), mime_type=mime_type)
        else:
            uploaded = await client.aio.files.upload(file=audio_path, config={"mime_type": mime_type})
            audio_part = uploaded

        response = await client.aio.models.generate_content(
            model=model.identifier,
            contents=[TRANSCRIPTION_PROMPT, audio_part],
        )
    except genai_errors.APIError as exc:
        raise _describe_api_error(exc, model) from exc
    except GeminiError:
        raise
    except Exception as exc:
        raise GeminiError(f"Could not reach the Gemini API: {exc}", 502) from exc
    finally:
        if uploaded is not None:
            try:
                await client.aio.files.delete(name=uploaded.name)
            except Exception:
                pass

    text = (response.text or "").strip()
    if not text:
        reason = None
        if response.candidates:
            reason = response.candidates[0].finish_reason
        elif response.prompt_feedback:
            reason = response.prompt_feedback.block_reason
        raise GeminiError(f"{model.label} returned an empty transcript (reason: {reason or 'unknown'}).", 502)
    return text
