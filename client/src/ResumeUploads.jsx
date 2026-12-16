import { useEffect, useState } from 'react'
import { resumeRequest } from './api.js'

export default function ResumeUploads({ getToken }) {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState(null)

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

  async function upload(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setUploading(true)
    setNotice(null)
    try {
      const { resume } = await resumeRequest(getToken, { form: data })
      setItems((current) => [resume, ...current])
      form.reset()
      setNotice({ message: 'Resume uploaded.' })
    } catch (error) {
      setNotice({ message: error.message, isError: true })
    } finally {
      setUploading(false)
    }
  }

  return (
    <section className="panel resume-panel" aria-labelledby="resume-title">
      <h2 id="resume-title">Resumes</h2>
      <form onSubmit={upload}>
        <fieldset disabled={uploading || loading || Boolean(loadError)}>
          <label>
            Resume version label
            <input
              name="label"
              maxLength={120}
              placeholder="e.g. SWE Intern Resume v3"
              required
            />
          </label>
          <label>
            PDF file
            <input
              name="resume"
              type="file"
              accept=".pdf,application/pdf"
              aria-describedby="resume-limit"
              required
            />
          </label>
          <small id="resume-limit">One PDF, up to 5 MB.</small>
          <button type="submit">
            {uploading ? 'Uploading…' : 'Upload resume'}
          </button>
        </fieldset>
        {notice && (
          <p
            className={notice.isError ? 'error' : 'success'}
            role={notice.isError ? 'alert' : 'status'}
          >
            {notice.message}
          </p>
        )}
      </form>
      <div className="resume-list" aria-busy={loading}>
        <h3>Uploaded versions</h3>
        {loading && <p role="status">Loading resumes…</p>}
        {loadError && (
          <p className="error" role="alert">
            {loadError} Refresh this page to retry.
          </p>
        )}
        {!loading &&
          !loadError &&
          (items.length > 0 ? (
            <ul className="resume-versions">
              {items.map(({ id, label }) => (
                <li key={id}>{label}</li>
              ))}
            </ul>
          ) : (
            <p>Your uploaded versions will appear here.</p>
          ))}
      </div>
    </section>
  )
}
