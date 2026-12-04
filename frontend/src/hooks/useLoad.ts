import { useCallback, useEffect, useState } from 'react'
import { ApiError, request } from '../services/api'

export function useLoad<T>(path: string) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<ApiError | null>(null)
  const [loading, setLoading] = useState(true)
  const [refresh, setRefresh] = useState(0)

  useEffect(() => {
    let live = true
    setLoading(true)
    request<T>(path)
      .then((value) => { if (live) { setData(value); setError(null) } })
      .catch((reason) => { if (live) setError(reason instanceof ApiError ? reason : new ApiError('Request failed', 0, String(reason))) })
      .finally(() => { if (live) setLoading(false) })
    return () => { live = false }
  }, [path, refresh])

  const reload = useCallback(() => setRefresh((value) => value + 1), [])
  return { data, error, loading, reload }
}
