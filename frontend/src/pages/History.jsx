import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import ErrorMessage from '../components/ErrorMessage.jsx'
import Spinner from '../components/Spinner.jsx'
import StatusBadge from '../components/StatusBadge.jsx'
import { formatClock, formatDate, formatSeconds } from '../components/labels.js'
import { api, errorMessage } from '../services/api.js'

export default function History() {
  const navigate = useNavigate()
  const [rows, setRows] = useState(null)
  const [models, setModels] = useState([])
  const [model, setModel] = useState('')
  const [reviewStatus, setReviewStatus] = useState('')
  const [error, setError] = useState(null)
  const [reload, setReload] = useState(0)

  // Filter options come from models that actually appear in the data.
  useEffect(() => {
    api.dashboardModels().then(setModels).catch(() => {})
  }, [reload])

  useEffect(() => {
    let active = true
    setRows(null)
    const params = {}
    if (model) params.model = model
    if (reviewStatus) {
      params.review_status = reviewStatus
      params.processing_status = 'completed'
    }
    api
      .listTranscriptions(params)
      .then((r) => active && setRows(r))
      .catch((e) => active && (setError(errorMessage(e)), setRows([])))
    return () => {
      active = false
    }
  }, [model, reviewStatus, reload])

  const remove = async (t) => {
    if (!window.confirm(`Delete transcription #${t.id} (${t.audio_filename}) and its feedback?`)) return
    try {
      await api.deleteTranscription(t.id)
      setReload((n) => n + 1)
    } catch (e) {
      setError(errorMessage(e))
    }
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <h1 className="text-xl font-semibold">Transcription History</h1>

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-full sm:w-64">
          <label className="label" htmlFor="f-model">Model</label>
          <select id="f-model" className="input" value={model} onChange={(e) => setModel(e.target.value)}>
            <option value="">All models</option>
            {models.map((m) => (
              <option key={m.model_identifier} value={m.model_identifier}>{m.model_name}</option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-64">
          <label className="label" htmlFor="f-status">Feedback status</label>
          <select id="f-status" className="input" value={reviewStatus} onChange={(e) => setReviewStatus(e.target.value)}>
            <option value="">All</option>
            <option value="pending_review">Pending Review</option>
            <option value="reviewed">Reviewed</option>
            <option value="corrected">Corrected</option>
          </select>
        </div>
      </div>

      <ErrorMessage message={error} onDismiss={() => setError(null)} />

      <div className="card relative overflow-x-auto p-0">
        {rows === null ? (
          <div className="p-5"><Spinner label="Loading…" /></div>
        ) : rows.length === 0 ? (
          <p className="p-5 text-sm text-gray-600">
            No transcriptions found. <Link to="/new" className="underline">Create one</Link>.
          </p>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="th text-right">#</th>
                <th className="th">Audio file</th>
                <th className="th">Model</th>
                <th className="th">Date</th>
                <th className="th text-right">Audio duration</th>
                <th className="th text-right">Processing time</th>
                <th className="th">Status</th>
                <th className="th text-right">Accuracy</th>
                <th className="th text-right"><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((t) => (
                <tr key={t.id} className="cursor-pointer hover:bg-gray-50" onClick={() => navigate(`/history/${t.id}`)}>
                  <td className="td text-right tabular-nums text-gray-500">{t.id}</td>
                  <td className="td font-medium" title={t.audio_filename}>
                    <span className="block max-w-56 truncate">{t.audio_filename}</span>
                  </td>
                  <td className="td whitespace-nowrap">{t.model_name}</td>
                  <td className="td whitespace-nowrap">{formatDate(t.created_at)}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{formatClock(t.audio_duration)}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{formatSeconds(t.processing_duration)}</td>
                  <td className="td whitespace-nowrap"><StatusBadge transcription={t} /></td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{t.accuracy_rating ? `${t.accuracy_rating} / 5` : '—'}</td>
                  <td className="td whitespace-nowrap text-right" onClick={(e) => e.stopPropagation()}>
                    <Link to={`/history/${t.id}`} className="mr-3 text-sm underline">Open</Link>
                    <button className="text-sm text-red-700 underline" onClick={() => remove(t)}>Delete</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
