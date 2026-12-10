import { diffWords } from 'diff'

/** Word-level diff: removed words (AI original) in red, added words (human correction) in green. */
export default function TranscriptDiff({ original, corrected }) {
  const parts = diffWords(original ?? '', corrected ?? '')
  const changed = parts.some((p) => p.added || p.removed)
  return (
    <div>
      <div className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-gray-600">
        <span><span className="bg-red-100 px-1 text-red-800 line-through">removed</span> = only in AI transcript</span>
        <span><span className="bg-green-100 px-1 text-green-800">added</span> = human correction</span>
      </div>
      <div className="whitespace-pre-wrap rounded-md border border-gray-200 bg-white p-3 text-sm leading-relaxed">
        {!changed && <p className="mb-2 text-xs text-gray-500">No differences — the human accepted the AI transcript as-is.</p>}
        {parts.map((p, i) =>
          p.added ? (
            <ins key={i} className="bg-green-100 text-green-900 no-underline">{p.value}</ins>
          ) : p.removed ? (
            <del key={i} className="bg-red-100 text-red-900">{p.value}</del>
          ) : (
            <span key={i}>{p.value}</span>
          ),
        )}
      </div>
    </div>
  )
}
