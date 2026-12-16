import { useEffect, useRef, useState } from 'react'
import { resumePdfRequest } from './api.js'

function ResumePreview({ pdf, label, onClose }) {
  const dialog = useRef(null)
  const frame = useRef(null)
  const download = useRef(null)

  useEffect(() => {
    const objectUrl = URL.createObjectURL(pdf)
    frame.current.src = objectUrl
    download.current.href = objectUrl
    if (!dialog.current.open) dialog.current.showModal()
    return () => URL.revokeObjectURL(objectUrl)
  }, [pdf])

  return (
    <dialog
      className="resume-preview"
      aria-label={label}
      ref={dialog}
      onClose={onClose}
    >
      <div className="resume-preview-header">
        <h2>{label}</h2>
        <a ref={download} download="resume.pdf">
          Download PDF
        </a>
        <form method="dialog">
          <button type="submit" className="secondary">
            Close preview
          </button>
        </form>
      </div>
      <iframe ref={frame} title={`${label} PDF preview`} />
    </dialog>
  )
}

export default function OpenResumeButton({ id, label, getToken }) {
  const [pdf, setPdf] = useState(null)
  const [opening, setOpening] = useState(false)
  const [error, setError] = useState('')

  async function openResume() {
    setOpening(true)
    setError('')
    try {
      setPdf(await resumePdfRequest(getToken, id))
    } catch (error) {
      setError(error.message)
    } finally {
      setOpening(false)
    }
  }

  return (
    <div className="resume-open-action">
      <button
        type="button"
        className="secondary"
        disabled={opening}
        onClick={openResume}
      >
        {opening ? 'Opening…' : 'Open PDF'}
      </button>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {pdf && (
        <ResumePreview pdf={pdf} label={label} onClose={() => setPdf(null)} />
      )}
    </div>
  )
}
