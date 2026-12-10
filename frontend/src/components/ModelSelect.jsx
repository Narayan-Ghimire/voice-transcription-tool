/** Model dropdown. Models the API reports as unavailable are disabled, never silently replaced. */
export default function ModelSelect({ models, value, onChange, disabled, loading, error }) {
  const selected = models.find((m) => m.key === value)
  return (
    <div>
      <label className="label" htmlFor="model-select">Transcription model</label>
      <select
        id="model-select"
        className="input"
        value={value}
        disabled={disabled || loading}
        onChange={(e) => onChange(e.target.value)}
      >
        <option value="">{loading ? 'Checking models…' : 'Select a model'}</option>
        {models.map((m) => (
          <option key={m.key} value={m.key} disabled={m.available === false}>
            {m.label}
            {m.available === false ? ' (unavailable)' : ''}
          </option>
        ))}
      </select>
      {error && <p className="mt-1 text-xs text-red-700">Could not load models: {error}</p>}
      {selected && (
        <p className="mt-1 text-xs text-gray-500">
          API id: <code>{selected.identifier}</code>
          {selected.available === null && selected.status_message ? ` — ${selected.status_message}` : ''}
        </p>
      )}
      {models.some((m) => m.available === false) && (
        <ul className="mt-1 text-xs text-amber-700">
          {models.filter((m) => m.available === false).map((m) => (
            <li key={m.key}>{m.label}: {m.status_message}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
