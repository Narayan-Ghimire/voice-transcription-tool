export const QUALITY_OPTIONS = [
  { value: 'excellent', label: 'Excellent' },
  { value: 'good', label: 'Good' },
  { value: 'average', label: 'Average' },
  { value: 'poor', label: 'Poor' },
  { value: 'completely_incorrect', label: 'Completely Incorrect' },
]

export const ACCURACY_OPTIONS = [
  { value: 1, label: '1 - Very Inaccurate' },
  { value: 2, label: '2 - Inaccurate' },
  { value: 3, label: '3 - Acceptable' },
  { value: 4, label: '4 - Accurate' },
  { value: 5, label: '5 - Very Accurate' },
]

export const ERROR_CATEGORIES = [
  { value: 'missing_words', label: 'Missing words' },
  { value: 'incorrect_words', label: 'Incorrect words' },
  { value: 'extra_words', label: 'Extra words' },
  { value: 'incorrect_punctuation', label: 'Incorrect punctuation' },
  { value: 'incorrect_speaker_attribution', label: 'Incorrect speaker attribution' },
  { value: 'language_detection_issue', label: 'Language detection issue' },
  { value: 'formatting_issue', label: 'Formatting issue' },
  { value: 'other', label: 'Other' },
]

export const REVIEW_STATUS = {
  pending_review: { label: 'Pending Review', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  reviewed: { label: 'Reviewed', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
  corrected: { label: 'Corrected', cls: 'bg-green-50 text-green-800 border-green-200' },
}

export const PROCESSING_STATUS = {
  processing: { label: 'Processing', cls: 'bg-gray-50 text-gray-700 border-gray-200' },
  completed: { label: 'Completed', cls: 'bg-gray-50 text-gray-700 border-gray-200' },
  failed: { label: 'Failed', cls: 'bg-red-50 text-red-700 border-red-200' },
}

export const labelFor = (options, value) => options.find((o) => o.value === value)?.label ?? value

export const formatSeconds = (s) => (s == null ? '—' : `${Number(s).toFixed(2)} s`)
/**
 * Audio length as m:ss.t (or h:mm:ss.t), e.g. 3.596 -> "0:03.6".
 * Keeps tenths so short clips aren't rounded up a whole second.
 */
export const formatClock = (s) => {
  if (s == null || !Number.isFinite(Number(s))) return '—'
  const tenths = Math.round(Number(s) * 10)
  const total = Math.floor(tenths / 10)
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = `${String(total % 60).padStart(2, '0')}.${tenths % 10}`
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}
export const formatDate = (iso) => (iso ? new Date(iso).toLocaleString() : '—')
export const formatBytes = (b) =>
  b == null ? '—' : b < 1024 * 1024 ? `${(b / 1024).toFixed(1)} KB` : `${(b / 1024 / 1024).toFixed(2)} MB`
