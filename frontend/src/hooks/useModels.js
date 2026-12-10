import { useCallback, useEffect, useState } from 'react'
import { api, errorMessage } from '../services/api.js'

/** Loads the configured models. Availability is verified live by the backend. */
export function useModels() {
  const [models, setModels] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [version, setVersion] = useState(0)
  // Call after a failed transcription: the backend may now know the model is unavailable.
  const reload = useCallback(() => setVersion((v) => v + 1), [])

  useEffect(() => {
    let active = true
    api
      .listModels(true)
      .then((m) => active && setModels(m))
      .catch((e) => active && setError(errorMessage(e)))
      .finally(() => active && setLoading(false))
    return () => {
      active = false
    }
  }, [version])

  return { models, loading, error, reload }
}
