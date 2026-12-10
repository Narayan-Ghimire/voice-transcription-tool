import { useState } from 'react'
import { Link } from 'react-router-dom'
import AudioInput from '../components/AudioInput.jsx'
import ErrorMessage from '../components/ErrorMessage.jsx'
import FeedbackForm from '../components/FeedbackForm.jsx'
import ModelSelect from '../components/ModelSelect.jsx'
import Spinner from '../components/Spinner.jsx'
import { formatSeconds } from '../components/labels.js'
import { useModels } from '../hooks/useModels.js'
import { api, errorMessage } from '../services/api.js'

export default function NewTranscription() {
  const { models, loading: modelsLoading, error: modelsError, reload: reloadModels } = useModels()
  const [file, setFile] = useState(null)
  const [audioDuration, setAudioDuration] = useState(null)
  const [model, setModel] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [result, setResult] = useState(null)
  const [inputKey, setInputKey] = useState(0)
  const modelUnavailable = models.find((m) => m.key === model)?.available === false

  const transcribe = async () => {
    if (busy || !file || !model || modelUnavailable) return // guard against double submission
    setBusy(true)
    setError(null)
    setResult(null)
    try {
      setResult(await api.transcribe(file, model, audioDuration))
    } catch (err) {
      setError(errorMessage(err))
      reloadModels()
    } finally {
      setBusy(false)
    }
  }

  const reset = () => {
    setFile(null)
    setAudioDuration(null)
    setResult(null)
    setError(null)
    setInputKey((k) => k + 1)
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-xl font-semibold">New Transcription</h1>

      <section className="card space-y-5">
        <AudioInput key={inputKey} file={file} onChange={setFile} onDuration={setAudioDuration} disabled={busy} />
        <div className="grid items-start gap-4 md:grid-cols-[1fr_auto]">
          <ModelSelect
            models={models}
            value={model}
            onChange={setModel}
            disabled={busy}
            loading={modelsLoading}
            error={modelsError}
          />
          <div className="flex flex-wrap gap-2 md:mt-6">
            <button type="button" className="btn-primary" onClick={transcribe} disabled={busy || !file || !model || modelUnavailable}>
              {busy ? 'Transcribing…' : 'Transcribe'}
            </button>
            {(result || file) && (
              <button type="button" className="btn-secondary" onClick={reset} disabled={busy}>
                Start over
              </button>
            )}
          </div>
        </div>
        {busy && <Spinner label="Sending audio to Gemini — this can take a while for long files…" />}
        <ErrorMessage message={error} onDismiss={() => setError(null)} />
      </section>

      {result && (
        <section className="card space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="text-lg font-semibold">Review transcript #{result.id}</h2>
            <p className="text-sm text-gray-600">
              {result.model_name} · {formatSeconds(result.processing_duration)} ·{' '}
              <Link to={`/history/${result.id}`} className="underline">open in history</Link>
            </p>
          </div>
          <FeedbackForm
            transcription={result}
            onSaved={(fb) => setResult((r) => ({ ...r, feedback: fb, review_status: fb.review_status }))}
          />
        </section>
      )}
    </div>
  )
}
