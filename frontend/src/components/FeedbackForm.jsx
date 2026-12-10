import { useEffect, useState } from 'react'
import { api, errorMessage } from '../services/api.js'
import ErrorMessage from './ErrorMessage.jsx'
import TranscriptDiff from './TranscriptDiff.jsx'
import { ACCURACY_OPTIONS, ERROR_CATEGORIES, QUALITY_OPTIONS, REVIEW_STATUS, formatDate } from './labels.js'

function initialState(t) {
  const fb = t.feedback
  return {
    quality_rating: fb?.quality_rating ?? '',
    accuracy_rating: fb?.accuracy_rating ?? '',
    corrected_transcript: fb?.corrected_transcript ?? t.generated_transcript ?? '',
    error_categories: fb?.error_categories ?? [],
    comments: fb?.comments ?? '',
  }
}

/**
 * Shows the original AI transcript (read-only) next to an editable correction,
 * plus the rating fields. Creates feedback with POST, edits it with PUT.
 * The original transcript is never sent back to the server.
 */
export default function FeedbackForm({ transcription, onSaved }) {
  const t = transcription
  const [form, setForm] = useState(() => initialState(t))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const [savedMsg, setSavedMsg] = useState(null)
  const [showDiff, setShowDiff] = useState(false)

  // Reset the form when switching to another transcription.
  useEffect(() => {
    setForm(initialState(t))
    setError(null)
    setSavedMsg(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.id])

  const isUpdate = !!t.feedback
  const edited = form.corrected_transcript.trim() !== (t.generated_transcript ?? '').trim()
  const set = (k, v) => {
    setSavedMsg(null)
    setForm((f) => ({ ...f, [k]: v }))
  }
  const toggleCategory = (c) =>
    set('error_categories', form.error_categories.includes(c)
      ? form.error_categories.filter((x) => x !== c)
      : [...form.error_categories, c])

  const submit = async (e) => {
    e.preventDefault()
    if (saving) return
    if (!form.quality_rating || !form.accuracy_rating) {
      setError('Please select both an overall quality and an accuracy rating.')
      return
    }
    setSaving(true)
    setError(null)
    const payload = {
      ...form,
      accuracy_rating: Number(form.accuracy_rating),
      comments: form.comments.trim() || null,
    }
    try {
      const fb = isUpdate ? await api.updateFeedback(t.id, payload) : await api.submitFeedback(t.id, payload)
      setSavedMsg(`Feedback ${isUpdate ? 'updated' : 'saved'} — status: ${REVIEW_STATUS[fb.review_status]?.label}`)
      onSaved?.(fb)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="space-y-6">
      {/* Transcript review */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div>
          <div className="mb-1 flex min-h-6 flex-wrap items-baseline justify-between gap-x-3">
            <span className="label mb-0">Original AI transcript (read-only)</span>
            <span className="text-xs text-gray-500">{t.model_name}</span>
          </div>
          <textarea className="input h-64 resize-y bg-gray-50 font-mono text-[13px]" value={t.generated_transcript ?? ''} readOnly />
        </div>
        <div>
          <div className="mb-1 flex min-h-6 flex-wrap items-baseline justify-between gap-x-3">
            <label className="label mb-0" htmlFor="corrected">3. Human correction</label>
            <span className="flex items-baseline gap-3 text-xs">
              {edited ? <span className="text-green-700">Edited</span> : <span className="text-gray-500">Unchanged</span>}
              <button
                type="button"
                className="text-gray-600 underline hover:text-gray-900 disabled:no-underline disabled:opacity-50"
                disabled={!edited}
                onClick={() => set('corrected_transcript', t.generated_transcript ?? '')}
              >
                Reset to original
              </button>
            </span>
          </div>
          <textarea
            id="corrected"
            className="input h-64 resize-y font-mono text-[13px]"
            value={form.corrected_transcript}
            onChange={(e) => set('corrected_transcript', e.target.value)}
          />
        </div>
      </div>

      <div>
        <button type="button" className="text-sm text-gray-700 underline" onClick={() => setShowDiff((s) => !s)}>
          {showDiff ? 'Hide' : 'Show'} differences between AI and corrected transcript
        </button>
        {showDiff && (
          <div className="mt-2">
            <TranscriptDiff original={t.generated_transcript} corrected={form.corrected_transcript} />
          </div>
        )}
      </div>

      {/* Ratings */}
      <div className="grid gap-6 md:grid-cols-2">
        <fieldset>
          <legend className="label">1. Overall quality *</legend>
          <div className="flex flex-wrap gap-2">
            {QUALITY_OPTIONS.map((o) => (
              <label
                key={o.value}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm ${
                  form.quality_rating === o.value ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white hover:bg-gray-100'
                }`}
              >
                <input
                  type="radio"
                  name="quality"
                  className="sr-only"
                  value={o.value}
                  checked={form.quality_rating === o.value}
                  onChange={() => set('quality_rating', o.value)}
                />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend className="label">2. Transcription accuracy *</legend>
          <div className="flex flex-wrap gap-2">
            {ACCURACY_OPTIONS.map((o) => (
              <label
                key={o.value}
                className={`cursor-pointer rounded-md border px-3 py-1.5 text-sm ${
                  Number(form.accuracy_rating) === o.value ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-300 bg-white hover:bg-gray-100'
                }`}
              >
                <input
                  type="radio"
                  name="accuracy"
                  className="sr-only"
                  value={o.value}
                  checked={Number(form.accuracy_rating) === o.value}
                  onChange={() => set('accuracy_rating', o.value)}
                />
                {o.label}
              </label>
            ))}
          </div>
        </fieldset>
      </div>

      <fieldset>
        <legend className="label">4. Error categories</legend>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {ERROR_CATEGORIES.map((c) => (
            <label key={c.value} className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-0.5 shrink-0"
                checked={form.error_categories.includes(c.value)}
                onChange={() => toggleCategory(c.value)}
              />
              {c.label}
            </label>
          ))}
        </div>
      </fieldset>

      <div>
        <label className="label" htmlFor="comments">5. Additional comments (optional)</label>
        <textarea
          id="comments"
          className="input h-20 resize-y"
          value={form.comments}
          onChange={(e) => set('comments', e.target.value)}
          placeholder="Anything else worth noting about this transcript…"
        />
      </div>

      <ErrorMessage message={error} onDismiss={() => setError(null)} />

      <div className="flex flex-wrap items-center gap-4">
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? 'Saving…' : isUpdate ? 'Update Feedback' : 'Submit Feedback'}
        </button>
        {savedMsg && <span className="text-sm text-green-700">{savedMsg}</span>}
        {t.feedback && !savedMsg && (
          <span className="text-xs text-gray-500">
            Last saved {formatDate(t.feedback.updated_at)} · {REVIEW_STATUS[t.feedback.review_status]?.label}
          </span>
        )}
      </div>
    </form>
  )
}
