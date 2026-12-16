import { useState } from 'react'
import { resumeRequest } from './api.js'
import OpenResumeButton from './OpenResumeButton.jsx'

export default function ResumeUploads({
  getToken,
  items,
  loading,
  loadError,
  addResume,
}) {
  const [uploading, setUploading] = useState(false)
  const [notice, setNotice] = useState(null)

  async function upload(event) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    setUploading(true)
    setNotice(null)
    try {
      const { resume } = await resumeRequest(getToken, { form: data })
      addResume(resume)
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
                <li key={id}>
                  <span>{label}</span>
                  <OpenResumeButton id={id} label={label} getToken={getToken} />
                </li>
              ))}
            </ul>
          ) : (
            <p>Your uploaded versions will appear here.</p>
          ))}
      </div>
    </section>
  )
}
