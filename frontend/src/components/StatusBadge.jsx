import { PROCESSING_STATUS, REVIEW_STATUS } from './labels.js'

/** Shows "Failed"/"Processing" when transcription didn't complete, otherwise the review status. */
export default function StatusBadge({ transcription }) {
  const t = transcription
  const s = t.processing_status !== 'completed' ? PROCESSING_STATUS[t.processing_status] : REVIEW_STATUS[t.review_status]
  return (
    <span className={`inline-block whitespace-nowrap rounded border px-2 py-0.5 text-xs font-medium ${s?.cls ?? ''}`}>
      {s?.label ?? t.review_status}
    </span>
  )
}
