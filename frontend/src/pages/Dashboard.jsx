import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import ErrorMessage from '../components/ErrorMessage.jsx'
import Spinner from '../components/Spinner.jsx'
import { formatSeconds } from '../components/labels.js'
import { api, errorMessage } from '../services/api.js'

function Stat({ label, value, hint }) {
  return (
    <div className="card">
      <div className="text-xs font-medium uppercase tracking-wide text-gray-500">{label}</div>
      <div className="mt-1 text-2xl font-semibold">{value}</div>
      {hint && <div className="mt-1 text-xs text-gray-500">{hint}</div>}
    </div>
  )
}

export default function Dashboard() {
  const [stats, setStats] = useState(null)
  const [models, setModels] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    Promise.all([api.dashboardStats(), api.dashboardModels()])
      .then(([s, m]) => {
        setStats(s)
        setModels(m)
      })
      .catch((e) => setError(errorMessage(e)))
  }, [])

  if (error) return <ErrorMessage message={error} />
  if (!stats) return <Spinner label="Loading dashboard…" />

  const avg = stats.average_accuracy_rating
  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <h1 className="text-xl font-semibold">Dashboard</h1>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat
          label="Total transcriptions"
          value={stats.total_transcriptions}
          hint={stats.failed_transcriptions ? `${stats.failed_transcriptions} failed` : null}
        />
        <Stat
          label="Reviewed"
          value={stats.reviewed_transcriptions}
          hint={`${stats.corrected_transcriptions} with human corrections`}
        />
        <Stat
          label="Pending reviews"
          value={stats.pending_reviews}
          hint={stats.pending_reviews ? <Link to="/history" className="underline">Review now</Link> : null}
        />
        <Stat label="Average accuracy" value={avg != null ? `${avg} / 5` : '—'} hint="Human rating, 1–5" />
      </div>

      <section className="card relative overflow-x-auto p-0">
        <h2 className="px-5 pt-4 pb-2 font-semibold">By model</h2>
        {models.length === 0 ? (
          <p className="px-5 pb-5 text-sm text-gray-600">No transcriptions yet.</p>
        ) : (
          <table className="w-full">
            <thead>
              <tr>
                <th className="th">Model</th>
                <th className="th text-right">Total</th>
                <th className="th text-right">Completed</th>
                <th className="th text-right">Failed</th>
                <th className="th text-right">Reviewed</th>
                <th className="th text-right">Corrected</th>
                <th className="th text-right">Avg. accuracy</th>
                <th className="th text-right">Avg. processing time</th>
              </tr>
            </thead>
            <tbody>
              {models.map((m) => (
                <tr key={m.model_identifier}>
                  <td className="td">
                    <div className="whitespace-nowrap font-medium">{m.model_name}</div>
                    <code className="text-xs text-gray-500">{m.model_identifier}</code>
                  </td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{m.total}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{m.completed}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{m.failed}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{m.reviewed}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{m.corrected}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{m.average_accuracy_rating != null ? `${m.average_accuracy_rating} / 5` : '—'}</td>
                  <td className="td whitespace-nowrap text-right tabular-nums">{formatSeconds(m.average_processing_duration)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="px-5 py-3 text-xs text-gray-500">
          Accuracy is based on human reviews only. Processing time says nothing about transcript quality.
        </p>
      </section>
    </div>
  )
}
