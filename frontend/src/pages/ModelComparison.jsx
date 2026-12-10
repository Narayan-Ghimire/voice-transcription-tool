import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ErrorMessage from '../components/ErrorMessage.jsx'
import Spinner from '../components/Spinner.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { formatDate, formatSeconds } from '../components/labels.js'
import { useModels } from '../hooks/useModels.js'
import { api, errorMessage } from '../services/api.js'

export default function ModelComparison() {
  const { models, loading: modelsLoading, reload: reloadModels } = useModels()
  const [audioFiles, setAudioFiles] = useState(null)
  const [audioPath, setAudioPath] = useState('')
  const [selectedModels, setSelectedModels] = useState([])
  const [results, setResults] = useState([])
  const [running, setRunning] = useState(false)
  const [errors, setErrors] = useState([])

  useEffect(() => {
    api.listAudioFiles().then(setAudioFiles).catch((e) => setErrors([errorMessage(e)]))
  }, [])

  const audio = audioFiles?.find((a) => a.audio_file_path === audioPath)

  // Load every completed transcription of the selected audio, with full transcript text.
  const loadResults = useCallback(async (path) => {
    if (!path) return setResults([])
    const rows = await api.listTranscriptions({ audio_file_path: path })
    const details = await Promise.all(rows.map((r) => api.getTranscription(r.id)))
    setResults(details.sort((a, b) => a.model_name.localeCompare(b.model_name) || a.id - b.id))
  }, [])

  useEffect(() => {
    setErrors([])
    loadResults(audioPath).catch((e) => setErrors([errorMessage(e)]))
  }, [audioPath, loadResults])

  const toggle = (key) =>
    setSelectedModels((s) => (s.includes(key) ? s.filter((k) => k !== key) : [...s, key]))

  const run = async () => {
    if (running || !audio || !selectedModels.length) return
    setRunning(true)
    setErrors([])
    const settled = await Promise.allSettled(
      selectedModels.map((m) => api.rerun(audio.latest_transcription_id, m)),
    )
    const errs = settled
      .map((s, i) => (s.status === 'rejected' ? `${models.find((m) => m.key === selectedModels[i])?.label}: ${errorMessage(s.reason)}` : null))
      .filter(Boolean)
    setErrors(errs)
    if (errs.length) {
      reloadModels()
      setSelectedModels((s) => s.filter((_, i) => settled[i]?.status !== 'rejected'))
    }
    await loadResults(audioPath).catch((e) => setErrors((x) => [...x, errorMessage(e)]))
    setAudioFiles(await api.listAudioFiles().catch(() => audioFiles))
    setRunning(false)
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <h1 className="text-xl font-semibold">Model Comparison</h1>

      <section className="card space-y-4">
        <div>
          <label className="label" htmlFor="audio">Previously uploaded audio</label>
          <select id="audio" className="input" value={audioPath} disabled={running} onChange={(e) => setAudioPath(e.target.value)}>
            <option value="">{audioFiles === null ? 'Loading…' : audioFiles.length ? 'Select an audio file' : 'No audio uploaded yet'}</option>
            {audioFiles?.map((a) => (
              <option key={a.audio_file_path} value={a.audio_file_path}>
                {a.audio_filename} — {formatDate(a.first_uploaded_at)} ({a.transcription_count} transcription{a.transcription_count === 1 ? '' : 's'})
              </option>
            ))}
          </select>
          {audioFiles?.length === 0 && (
            <p className="mt-1 text-sm text-gray-600">Upload audio on the <Link to="/new" className="underline">New Transcription</Link> page first.</p>
          )}
        </div>

        {audio && (
          <>
            <audio controls src={api.audioUrl(audio.latest_transcription_id)} className="w-full" />
            <fieldset>
              <legend className="label">Run with models</legend>
              <div className="flex flex-wrap gap-4">
                {modelsLoading && <Spinner label="Checking models…" />}
                {models.map((m) => (
                  <label key={m.key} className={`flex items-center gap-2 text-sm ${m.available === false ? 'text-gray-400' : ''}`}>
                    <input
                      type="checkbox"
                      checked={selectedModels.includes(m.key)}
                      disabled={running || m.available === false}
                      onChange={() => toggle(m.key)}
                    />
                    {m.label}
                    {m.available === false && ' (unavailable)'}
                  </label>
                ))}
              </div>
            </fieldset>
            <div className="flex flex-wrap items-center gap-4">
              <button className="btn-primary" onClick={run} disabled={running || !selectedModels.length}>
                {running ? 'Transcribing…' : 'Transcribe with selected models'}
              </button>
              {running && <Spinner label="Running models in parallel…" />}
            </div>
          </>
        )}
        {errors.map((e, i) => <ErrorMessage key={i} message={e} />)}
      </section>

      {audio && (
        <section className="space-y-2">
          <p className="text-sm text-gray-600">
            Human accuracy ratings are the basis for comparison. A faster model is not necessarily a more accurate one —
            review each transcript before drawing conclusions.
          </p>
          {results.length === 0 ? (
            <p className="text-sm text-gray-600">No transcriptions of this audio yet.</p>
          ) : (
            <div className={`grid gap-4 ${results.length >= 3 ? 'md:grid-cols-2 xl:grid-cols-3' : results.length === 2 ? 'md:grid-cols-2' : ''}`}>
              {results.map((r) => (
                <div key={r.id} className="card flex flex-col gap-3">
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold">{r.model_name}</h3>
                      <StatusBadge transcription={r} />
                    </div>
                    <code className="text-xs text-gray-500">{r.model_identifier}</code>
                  </div>
                  <dl className="grid grid-cols-2 gap-2 text-sm">
                    <div><dt className="text-xs text-gray-500">Processing time</dt><dd>{formatSeconds(r.processing_duration)}</dd></div>
                    <div>
                      <dt className="text-xs text-gray-500">Human accuracy</dt>
                      <dd>{r.feedback ? `${r.feedback.accuracy_rating} / 5` : <span className="text-amber-700">Not reviewed</span>}</dd>
                    </div>
                  </dl>
                  {r.processing_status === 'failed' ? (
                    <ErrorMessage message={r.error_message} />
                  ) : (
                    <div className="max-h-96 flex-1 overflow-y-auto whitespace-pre-wrap rounded-md border border-gray-200 bg-gray-50 p-3 font-mono text-[13px]">
                      {r.generated_transcript}
                    </div>
                  )}
                  <div className="flex items-center justify-between text-xs text-gray-500">
                    <span className="tabular-nums">#{r.id} · {formatDate(r.created_at)}</span>
                    {r.processing_status === 'completed' && (
                      <Link to={`/history/${r.id}`} className="text-sm text-gray-900 underline">
                        {r.feedback ? 'View review' : 'Review'}
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  )
}
