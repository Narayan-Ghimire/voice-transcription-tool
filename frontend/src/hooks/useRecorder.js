import { useCallback, useEffect, useRef, useState } from 'react'

const CANDIDATE_TYPES = [
  { mime: 'audio/webm;codecs=opus', ext: 'webm' },
  { mime: 'audio/webm', ext: 'webm' },
  { mime: 'audio/ogg;codecs=opus', ext: 'ogg' },
  { mime: 'audio/mp4', ext: 'm4a' },
]

function pickType() {
  if (typeof MediaRecorder === 'undefined') return null
  return CANDIDATE_TYPES.find((t) => MediaRecorder.isTypeSupported(t.mime)) ?? { mime: '', ext: 'webm' }
}

/** Browser audio recording via MediaRecorder. Produces a File ready for upload. */
export function useRecorder() {
  const [isRecording, setIsRecording] = useState(false)
  const [recordedFile, setRecordedFile] = useState(null)
  const [elapsed, setElapsed] = useState(0)
  const [recordedDuration, setRecordedDuration] = useState(null)
  const [error, setError] = useState(null)
  const recorderRef = useRef(null)
  const streamRef = useRef(null)
  const timerRef = useRef(null)

  const cleanup = () => {
    clearInterval(timerRef.current)
    streamRef.current?.getTracks().forEach((t) => t.stop())
    streamRef.current = null
  }

  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
    cleanup()
  }, [])

  const start = useCallback(async () => {
    setError(null)
    const type = pickType()
    if (!type || !navigator.mediaDevices?.getUserMedia) {
      setError('Audio recording is not supported in this browser.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      streamRef.current = stream
      const recorder = new MediaRecorder(stream, type.mime ? { mimeType: type.mime } : undefined)
      const chunks = []
      recorder.ondataavailable = (e) => e.data.size > 0 && chunks.push(e.data)
      recorder.onstop = () => {
        cleanup()
        setRecordedDuration((Date.now() - startedAt) / 1000)
        const mime = (recorder.mimeType || type.mime || 'audio/webm').split(';')[0]
        const blob = new Blob(chunks, { type: mime })
        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19)
        setRecordedFile(new File([blob], `recording-${stamp}.${type.ext}`, { type: mime }))
        setIsRecording(false)
      }
      recorderRef.current = recorder
      setRecordedFile(null)
      setElapsed(0)
      const startedAt = Date.now()
      recorder.start()
      setIsRecording(true)
      timerRef.current = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 500)
    } catch (err) {
      cleanup()
      setError(
        err?.name === 'NotAllowedError'
          ? 'Microphone permission was denied. Allow microphone access in your browser and try again.'
          : `Could not start recording: ${err?.message || err}`,
      )
    }
  }, [])

  const stop = useCallback(() => {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }, [])

  const discard = useCallback(() => {
    setRecordedFile(null)
    setRecordedDuration(null)
    setElapsed(0)
  }, [])

  return { isRecording, recordedFile, recordedDuration, elapsed, error, start, stop, discard }
}
