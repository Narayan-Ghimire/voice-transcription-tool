import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import ErrorMessage from '../components/ErrorMessage.jsx'
import FeedbackForm from '../components/FeedbackForm.jsx'
import Spinner from '../components/Spinner.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import TranscriptDiff from '../components/TranscriptDiff.jsx'
import { ERROR_CATEGORIES, QUALITY_OPTIONS, formatBytes, formatClock, formatDate, formatSeconds, labelFor } from '../components/labels.js'
import { api, errorMessage } from '../services/api.js'

export default function TranscriptionDetail() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [t, setT] = useState(null)
  const [error, setError] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(() => {
    setError(null)
    api.getTranscription(id).then(setT).catch((e) => setError(errorMessage(e)))
  }, [id])
  useEffect(load, [load])

  const remove = async () => {
    if (!window.confirm(`Delete transcription #${id} and its feedback? This cannot be undone.`)) return
    setDeleting(true)
    try {
      await api.deleteTranscription(id)
      navigate('/history')
    } catch (e) {
      setError(errorMessage(e))
      setDeleting(false)
    }
  }

  if (error && !t) return <ErrorMessage message={error} />
  if (!t) return <Spinner label="Loading…" />

  const fb = t.feedback
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <Link to="/history" className="text-sm text-gray-600 underline">← History</Link>
          <h1 className="mt-1 text-xl font-semibold">Transcription #{t.id}</h1>
        </div>
        <div className="flex flex-wrap gap-2">
          {(fb?.corrected_transcript || t.generated_transcript) && (
            <Link
              to="/tts"
              state={{ text: fb?.corrected_transcript || t.generated_transcript }}
              className="btn-secondary"
            >
              Listen (Text to Speech)
            </Link>
          )}
          <button className="btn-danger" onClick={remove} disabled={deleting}>
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
      <ErrorMessage message={error} onDismiss={() => setError(null)} />

      <section className="card space-y-4">
        <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
          <div><dt className="text-xs text-gray-500">Audio file</dt><dd className="break-all font-medium">{t.audio_filename}</dd></div>
          <div><dt className="text-xs text-gray-500">Model</dt><dd>{t.model_name}<br /><code className="text-xs text-gray-500">{t.model_identifier}</code></dd></div>
          <div><dt className="text-xs text-gray-500">Created</dt><dd>{formatDate(t.created_at)}</dd></div>
          <div><dt className="text-xs text-gray-500">Status</dt><dd><StatusBadge transcription={t} /></dd></div>
          <div><dt className="text-xs text-gray-500">Processing time</dt><dd>{formatSeconds(t.processing_duration)}</dd></div>
          <div><dt className="text-xs text-gray-500">Audio duration</dt><dd>{formatClock(t.audio_duration)}</dd></div>
          <div><dt className="text-xs text-gray-500">Size / type</dt><dd>{formatBytes(t.audio_size_bytes)} · {t.audio_mime_type}</dd></div>
          <div><dt className="text-xs text-gray-500">Accuracy rating</dt><dd>{fb ? `${fb.accuracy_rating} / 5` : '—'}</dd></div>
          <div><dt className="text-xs text-gray-500">Quality</dt><dd>{fb ? labelFor(QUALITY_OPTIONS, fb.quality_rating) : '—'}</dd></div>
        </dl>
        <audio controls src={api.audioUrl(t.id)} className="w-full" />
        {t.processing_status === 'failed' && <ErrorMessage message={`Transcription failed: ${t.error_message}`} />}
      </section>

      {fb && (
        <section className="card space-y-3">
          <h2 className="font-semibold">Saved review</h2>
          <p className="text-sm">
            <span className="text-gray-500">Error categories: </span>
            {fb.error_categories.length ? fb.error_categories.map((c) => labelFor(ERROR_CATEGORIES, c)).join(', ') : 'none'}
          </p>
          <p className="whitespace-pre-wrap text-sm">
            <span className="text-gray-500">Comments: </span>{fb.comments || '—'}
          </p>
          <h3 className="pt-2 text-sm font-medium">Original vs. saved correction</h3>
          <TranscriptDiff original={t.generated_transcript} corrected={fb.corrected_transcript} />
        </section>
      )}

      {t.processing_status === 'completed' && (
        <section className="card space-y-4">
          <h2 className="font-semibold">{fb ? 'Edit feedback' : 'Review this transcript'}</h2>
          <FeedbackForm transcription={t} onSaved={load} />
        </section>
      )}
    </div>
  )
}
