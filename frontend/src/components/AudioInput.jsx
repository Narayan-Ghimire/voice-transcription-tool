import { useEffect, useRef, useState } from 'react'
import { useRecorder } from '../hooks/useRecorder.js'
import { useObjectUrl } from '../hooks/useObjectUrl.js'
import { formatBytes, formatClock } from './labels.js'

const ACCEPT = '.wav,.mp3,.m4a,.webm,.ogg,audio/*'
const ALLOWED_EXT = ['wav', 'mp3', 'm4a', 'webm', 'ogg']

/** Upload or record audio. Calls onChange(file | null). */
export default function AudioInput({ file, onChange, onDuration, disabled }) {
  const [mode, setMode] = useState('upload')
  const [duration, setDuration] = useState(null)
  const [uploadError, setUploadError] = useState(null)
  const inputRef = useRef(null)
  const recorder = useRecorder()
  const url = useObjectUrl(file)

  const updateDuration = (d) => {
    const value = Number.isFinite(d) && d > 0 ? d : null
    setDuration(value)
    onDuration?.(value)
  }

  const pickFile = (f) => {
    setUploadError(null)
    updateDuration(null)
    if (!f) return onChange(null)
    const ext = f.name.split('.').pop()?.toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) {
      setUploadError(`Unsupported file type ".${ext}". Use WAV, MP3, M4A, WEBM or OGG.`)
      return onChange(null)
    }
    onChange(f)
  }

  const switchMode = (m) => {
    setMode(m)
    updateDuration(null)
    onChange(null)
    recorder.discard()
    if (inputRef.current) inputRef.current.value = ''
  }

  // When a recording finishes, hand it to the parent.
  useEffect(() => {
    if (recorder.recordedFile) onChange(recorder.recordedFile)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [recorder.recordedFile])

  const mmss = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`

  return (
    <div className="space-y-4">
      <div className="inline-flex rounded-md border border-gray-300 p-0.5">
        {['upload', 'record'].map((m) => (
          <button
            key={m}
            type="button"
            disabled={disabled || recorder.isRecording}
            onClick={() => switchMode(m)}
            className={`rounded px-3 py-1.5 text-sm ${mode === m ? 'bg-gray-900 text-white' : 'text-gray-700 hover:bg-gray-100'}`}
          >
            {m === 'upload' ? 'Upload file' : 'Record audio'}
          </button>
        ))}
      </div>

      {mode === 'upload' && (
        <label
          className="flex cursor-pointer flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-300 bg-gray-50 px-4 py-8 text-sm text-gray-600 hover:bg-gray-100"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            if (!disabled) pickFile(e.dataTransfer.files?.[0])
          }}
        >
          <span className="font-medium text-gray-800">Click to choose an audio file, or drop it here</span>
          <span className="mt-1 text-xs">WAV, MP3, M4A, WEBM, OGG</span>
          <input
            ref={inputRef}
            type="file"
            accept={ACCEPT}
            className="hidden"
            disabled={disabled}
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </label>
      )}

      {mode === 'record' && (
        <div className="flex flex-wrap items-center gap-3">
          {!recorder.isRecording ? (
            <button type="button" className="btn-primary" onClick={recorder.start} disabled={disabled || !!file}>
              ● Record
            </button>
          ) : (
            <button type="button" className="btn-danger" onClick={recorder.stop}>
              ■ Stop Recording
            </button>
          )}
          {recorder.isRecording && <span className="text-sm text-red-700">Recording… {mmss(recorder.elapsed)}</span>}
          {file && !recorder.isRecording && (
            <button type="button" className="btn-secondary" disabled={disabled} onClick={() => switchMode('record')}>
              Discard &amp; record again
            </button>
          )}
        </div>
      )}

      {(uploadError || recorder.error) && <p className="text-sm text-red-700">{uploadError || recorder.error}</p>}

      {file && url && (
        <div className="rounded-md border border-gray-200 bg-white p-3">
          <dl className="mb-3 grid grid-cols-2 gap-x-4 gap-y-1 text-sm sm:grid-cols-4">
            <div className="col-span-2">
              <dt className="text-xs text-gray-500">File</dt>
              <dd className="truncate font-medium" title={file.name}>{file.name}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Size</dt>
              <dd>{formatBytes(file.size)}</dd>
            </div>
            <div>
              <dt className="text-xs text-gray-500">Duration</dt>
              <dd>{formatClock(duration)}</dd>
            </div>
            <div className="col-span-2">
              <dt className="text-xs text-gray-500">Type</dt>
              <dd>{file.type || 'unknown'}</dd>
            </div>
          </dl>
          <audio
            controls
            src={url}
            className="w-full"
            onLoadedMetadata={(e) => {
              // Some browsers report Infinity for fresh WebM recordings; use the recorder's own timing then.
              const d = e.currentTarget.duration
              updateDuration(Number.isFinite(d) ? d : mode === 'record' ? recorder.recordedDuration : null)
            }}
          />
        </div>
      )}
    </div>
  )
}
