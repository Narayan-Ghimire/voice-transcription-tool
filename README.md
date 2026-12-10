# Voice-to-Text Transcription & Human Feedback Tool

A small local web app for transcribing audio with Google Gemini models and auditing the results:

- Upload audio (WAV, MP3, M4A, WEBM, OGG) or record it in the browser
- Pick a Gemini model (3.1 Flash-Lite or 3.5 Flash-Lite) and get a verbatim transcript
- Review the transcript: quality and accuracy ratings, a human-corrected transcript, error categories, comments
- History with filters, a word-level diff between the AI and corrected text, and deletion
- Dashboard with totals, pending reviews, average accuracy, and per-model stats
- Model comparison: run the same audio through several models and see the results side by side

The original AI transcript is **never overwritten**. Corrections are stored separately in the `feedback` table, and the database layer refuses any change to `generated_transcript` once it is set.

| Part | Stack | URL |
|---|---|---|
| Frontend | React 19 + Vite, Tailwind CSS v4, Axios | http://localhost:5173 |
| Backend | FastAPI, SQLAlchemy 2, SQLite, Google Gen AI SDK | http://localhost:8000 |
| API docs | Swagger UI | http://localhost:8000/docs |

---

## 1. Prerequisites

- **Python 3.11+**, with the `venv` module (on Debian/Ubuntu: `sudo apt install python3-venv`, or `python3.X-venv` for your version)
- **Node.js 18+** and npm
- A **Gemini API key** from https://aistudio.google.com/apikey
- Optional: **ffmpeg/ffprobe** (`sudo apt install ffmpeg`), used to measure audio length. Without it, the length the browser reports is used.
- A modern browser (Chrome, Firefox, Edge, or Safari). Recording needs microphone permission and only works on `localhost` or HTTPS.

## 2. Backend setup

```bash
cd backend

# Create and activate a virtual environment
python3 -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate

# Install dependencies
pip install -r requirements.txt

# Configure your API key
cp .env.example .env
# then edit .env and set GEMINI_API_KEY=...

# Start the API server (from the backend/ folder)
uvicorn app.main:app --reload --port 8000
```

On first start the server creates the SQLite database `backend/transcriptions.db`. Uploaded audio goes into `backend/uploads/`. Both survive restarts.

Open http://localhost:8000/docs to try the API directly.

## 3. Frontend setup

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

Open **http://localhost:5173**.

The Vite dev server proxies every `/api/...` request to `http://localhost:8000`, so the browser never talks to Gemini and never sees the API key.

## 4. Using the app

1. **New Transcription**: upload a file or switch to *Record audio* (Record → Stop Recording → listen → *Discard & record again* if needed). Choose a model and click **Transcribe**.
2. The original transcript (read-only) and an editable **Human correction** box appear side by side. Fill in the ratings, tick any error categories, add comments, and click **Submit Feedback**.
   - If the correction matches the AI text, the status becomes **Reviewed**. If it differs, the status becomes **Corrected**. Without feedback the status stays **Pending Review**.
   - Feedback can be changed later; saving again updates it (`PUT`).
3. **History**: shows audio duration and processing time for each file. Filter by model and feedback status, open any entry to listen to the audio, see the saved review and the AI-vs-corrected diff, edit the feedback, or delete it.
4. **Model Comparison**: pick a previously uploaded audio file, tick models, and run them. Results appear side by side with processing time and the human accuracy rating. Click **Review** on each one to rate it. Compare models on accuracy ratings, not speed.
5. **Dashboard**: totals, pending reviews, average accuracy, and a per-model table.

## 5. Models

Models are configured in [`backend/app/config.py`](backend/app/config.py) (`DEFAULT_MODELS`). Each entry has:

- `key`: the value the UI sends
- `label`: the name shown in the UI
- `identifier`: the real Gemini API model id

| UI label | API identifier |
|---|---|
| Gemini 3.1 Flash-Lite | `gemini-3.1-flash-lite` |
| Gemini 3.5 Flash-Lite | `gemini-3.5-flash-lite` |

These identifiers were checked against the Gemini API documentation in December 2026. Google renames and retires models over time, so the app also checks each identifier live:

- `GET /api/models` calls the Gemini API's `models.get` for each identifier and returns `available: true/false/null`. Results are cached for 10 minutes; `null` means the check couldn't run, for example because no key is set.
- The UI disables any model the API reports as missing.
- If a model fails during transcription, you get a clear error naming the model. The app **never falls back to another model on its own**. The failed attempt is saved in history with status *Failed*.

To add, remove, or rename models without editing code, set `GEMINI_MODELS` in `.env`:

```env
GEMINI_MODELS=[{"key":"flash-lite-35","label":"Gemini 3.5 Flash-Lite","identifier":"gemini-3.5-flash-lite"},{"key":"flash-31","label":"Gemini 3.1 Flash-Lite (preview)","identifier":"gemini-3.1-flash-lite-preview"}]
```

The transcription prompt lives in [`backend/app/services/gemini_service.py`](backend/app/services/gemini_service.py) (`TRANSCRIPTION_PROMPT`). It asks for verbatim text in the original language, no summarizing or translating, `[unintelligible]` for unclear parts, and speaker labels when there is more than one speaker.

## 6. API reference

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/transcriptions` | Upload audio (`multipart`: `file`, `model`) and transcribe |
| GET | `/api/transcriptions` | History. Filters: `model`, `review_status`, `processing_status`, `audio_file_path` |
| GET | `/api/transcriptions/{id}` | One transcription, including its feedback |
| DELETE | `/api/transcriptions/{id}` | Delete a transcription and its feedback (the audio file is deleted once no other transcription uses it) |
| GET | `/api/transcriptions/{id}/audio` | Stream the original audio |
| POST | `/api/transcriptions/{id}/rerun` | Transcribe the same audio with another model (`{"model": "<key>"}`) |
| GET | `/api/audio-files` | Distinct uploaded audio files (used by Model Comparison) |
| POST | `/api/transcriptions/{id}/feedback` | Submit feedback (`409` if it already exists) |
| GET | `/api/transcriptions/{id}/feedback` | Get feedback (`404` if none) |
| PUT | `/api/transcriptions/{id}/feedback` | Update feedback |
| GET | `/api/dashboard/stats` | Totals, reviewed, pending, average accuracy |
| GET | `/api/dashboard/models` | Per-model statistics |
| GET | `/api/models` | Configured models with live availability (`?verify=false` skips the check) |
| GET | `/api/health` | Health check; also reports whether an API key is configured |

Feedback body:

```json
{
  "quality_rating": "excellent | good | average | poor | completely_incorrect",
  "accuracy_rating": 1,
  "corrected_transcript": "…",
  "error_categories": ["missing_words", "incorrect_words", "extra_words", "incorrect_punctuation",
                       "incorrect_speaker_attribution", "language_detection_issue", "formatting_issue", "other"],
  "comments": "optional"
}
```

## 7. Database

SQLite file: `backend/transcriptions.db`. Tables are created automatically.

- **transcriptions**: `id, audio_filename, audio_file_path, audio_mime_type, audio_size_bytes, audio_duration (seconds of audio), model_name, model_identifier, generated_transcript, processing_status (processing|completed|failed), processing_duration (seconds Gemini took), error_message, created_at`
- **feedback** (at most one per transcription): `id, transcription_id (FK, cascade delete), quality_rating, accuracy_rating, corrected_transcript, error_categories (JSON), comments, review_status (reviewed|corrected), created_at, updated_at`

A transcription with no feedback row is *Pending Review*.

To start fresh, stop the backend and delete `backend/transcriptions.db` and the files in `backend/uploads/`.

## 8. Running the tests

The backend tests stub out Gemini, so they need no API key and no network:

```bash
cd backend
source .venv/bin/activate
pip install pytest httpx
python -m pytest -q
```

## 9. Limits

- Max upload size: 25 MB by default (`MAX_UPLOAD_MB` in `.env`). Files over about 18 MB go through the Gemini Files API instead of being sent inline.
- Transcription runs while the request waits, so a long recording keeps the request open until Gemini answers. The UI shows a loading indicator and disables the button so the same audio isn't submitted twice.

## 10. Troubleshooting

| Problem | Fix |
|---|---|
| `GEMINI_API_KEY is not set` | Create `backend/.env` from `.env.example`, set the key, and restart uvicorn. |
| Model shown as *(unavailable)* or error *"is not available for this API key"* | The identifier doesn't exist or your key can't use it. Check https://ai.google.dev/gemini-api/docs/models and update `config.py` or `GEMINI_MODELS`. |
| *"model … is no longer available to new users"* | Google still lists the model but won't run it for newer API keys. After the first failure, the app disables it in the dropdown until the backend restarts. To hide it permanently, remove it from `DEFAULT_MODELS` in `config.py`, or override the list with `GEMINI_MODELS` in `.env`. |
| `429` / quota exceeded | You've hit the Gemini rate limit. Wait, or check quota in Google AI Studio. |
| UI shows *"Cannot reach the backend"* | Start the backend on port 8000. Both servers must be running. |
| `The virtual environment was not created successfully because ensurepip is not available` | Install the venv package: `sudo apt install python3-venv` (or `python3.X-venv` matching `python3 --version`). |
| `ModuleNotFoundError: No module named 'app'` | Run uvicorn from inside `backend/`. |
| `[Errno 98] Address already in use` (port 8000 taken) | Find the process with `ss -ltnp \| grep 8000`. Either stop it, or run the backend on another port: `uvicorn app.main:app --reload --port 8001`, then start the frontend with `API_TARGET=http://localhost:8001 npm run dev`. Swagger is then at http://localhost:8001/docs. |
| Port 5173 already in use | Stop the other Vite server, or run `npm run dev -- --port 5174` and add that origin to `CORS_ORIGINS` in `.env`. |
| Microphone not working | Allow microphone access in the browser and open the app via `http://localhost:5173` (not a LAN IP; browsers block the mic on plain HTTP except localhost). |
| `415 Unsupported file type` | Only `.wav .mp3 .m4a .webm .ogg` are accepted. Convert with e.g. `ffmpeg -i in.flac out.mp3`. |
| Gemini rejects an M4A file | Some M4A files use codecs Gemini can't read. Convert to MP3 or WAV with ffmpeg. |
