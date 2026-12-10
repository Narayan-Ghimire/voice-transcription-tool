export default function ErrorMessage({ message, onDismiss }) {
  if (!message) return null
  return (
    <div className="flex items-start justify-between gap-4 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800" role="alert">
      <span className="whitespace-pre-wrap">{message}</span>
      {onDismiss && (
        <button type="button" onClick={onDismiss} className="text-red-600 hover:text-red-900" aria-label="Dismiss">
          ✕
        </button>
      )}
    </div>
  )
}
