import axios from 'axios'

// Requests go to /api on the Vite dev server, which proxies to FastAPI (see vite.config.js).
const http = axios.create({ baseURL: '/api' })

/** Turn any axios error into a readable message. */
export function errorMessage(err) {
  if (err?.response) {
    const detail = err.response.data?.detail
    if (typeof detail === 'string') return detail
    if (Array.isArray(detail)) return detail.map((d) => `${d.loc?.slice(1).join('.')}: ${d.msg}`).join('; ')
    return `Request failed (${err.response.status} ${err.response.statusText})`
  }
  if (err?.request) return 'Cannot reach the backend at http://localhost:8000. Is the FastAPI server running?'
  return err?.message || 'Unknown error'
}

export const api = {
  listModels: (verify = true) => http.get('/models', { params: { verify } }).then((r) => r.data),

  transcribe: (file, model, audioDuration) => {
    const form = new FormData()
    form.append('file', file)
    form.append('model', model)
    // Browser-measured length; the backend prefers its own ffprobe measurement when available.
    if (Number.isFinite(audioDuration) && audioDuration > 0) form.append('audio_duration', String(audioDuration))
    return http.post('/transcriptions', form).then((r) => r.data)
  },
  rerun: (id, model) => http.post(`/transcriptions/${id}/rerun`, { model }).then((r) => r.data),
  listTranscriptions: (params = {}) => http.get('/transcriptions', { params }).then((r) => r.data),
  getTranscription: (id) => http.get(`/transcriptions/${id}`).then((r) => r.data),
  deleteTranscription: (id) => http.delete(`/transcriptions/${id}`),
  audioUrl: (id) => `/api/transcriptions/${id}/audio`,
  listAudioFiles: () => http.get('/audio-files').then((r) => r.data),

  getFeedback: (id) => http.get(`/transcriptions/${id}/feedback`).then((r) => r.data),
  submitFeedback: (id, data) => http.post(`/transcriptions/${id}/feedback`, data).then((r) => r.data),
  updateFeedback: (id, data) => http.put(`/transcriptions/${id}/feedback`, data).then((r) => r.data),

  dashboardStats: () => http.get('/dashboard/stats').then((r) => r.data),
  dashboardModels: () => http.get('/dashboard/models').then((r) => r.data),

  ttsConfig: () => http.get('/tts/config').then((r) => r.data),
  ttsVoices: () => http.get('/tts/voices').then((r) => r.data),
  /** Returns an MP3 Blob. Errors come back as JSON inside the blob, so decode them for errorMessage(). */
  textToSpeech: (text, voiceId) =>
    http
      .post('/tts', { text, voice_id: voiceId }, { responseType: 'blob' })
      .then((r) => r.data)
      .catch(async (err) => {
        const data = err?.response?.data
        if (data instanceof Blob) {
          try {
            err.response.data = JSON.parse(await data.text())
          } catch {
            /* leave as-is */
          }
        }
        throw err
      }),
}
