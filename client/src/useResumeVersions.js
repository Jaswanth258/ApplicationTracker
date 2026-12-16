import { useEffect, useState } from 'react'
import { resumeRequest } from './api.js'

export function useResumeVersions(getToken) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    resumeRequest(getToken, { signal: controller.signal })
      .then(({ resumes }) => {
        if (!controller.signal.aborted) setItems(resumes)
      })
      .catch((error) => {
        if (!controller.signal.aborted) setLoadError(error.message)
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })
    return () => controller.abort()
  }, [getToken])

  function addResume(resume) {
    setItems((current) => [resume, ...current])
  }

  return { items, loading, loadError, addResume }
}
