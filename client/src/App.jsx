import { SignIn, UserButton, useAuth } from '@clerk/react'
import { useEffect, useState } from 'react'
import { applicationRequest } from './api.js'

const options = {
  type: ['Internship', 'Job'],
  stage: ['Applied', 'Assessment', 'Interview'],
  status: ['In progress', 'Offer received', 'Rejected', 'Withdrawn'],
}

function SelectField({ name, label }) {
  return (
    <label>
      {label}
      <select name={name}>
        {options[name].map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </label>
  )
}

function Tracker({ getToken }) {
  const [items, setItems] = useState([])
  const [load, setLoad] = useState({ state: 'loading' })
  const [retryCount, setRetryCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)

  useEffect(() => {
    const controller = new AbortController()
    applicationRequest(getToken, { signal: controller.signal })
      .then(({ applications }) => {
        if (!controller.signal.aborted) {
          setItems(applications)
          setLoad({ state: 'ready' })
        }
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setLoad({ state: 'error', message: error.message })
      })
    return () => controller.abort()
  }, [getToken, retryCount])

  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const details = Object.fromEntries(new FormData(form))
    setSaving(true)
    setNotice(null)
    try {
      const { application } = await applicationRequest(getToken, {
        method: 'POST',
        details,
      })
      setItems((current) => [application, ...current])
      form.reset()
      setNotice({ message: 'Application saved.' })
    } catch (error) {
      setNotice({ message: error.message, isError: true })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="layout">
      <header className="topbar">
        <a href="/" className="brand">
          Application Tracker
        </a>
        <UserButton />
      </header>
      <main className="dashboard">
        <h1>My applications</h1>
        <div className="workspace">
          <section className="panel" aria-labelledby="form-title">
            <h2 id="form-title">Add an application</h2>
            <form onSubmit={save}>
              <fieldset disabled={saving || load.state !== 'ready'}>
                <label>
                  Company
                  <input
                    name="company"
                    autoComplete="organization"
                    maxLength={120}
                    required
                  />
                </label>
                <label>
                  Role
                  <input
                    name="role"
                    autoComplete="organization-title"
                    maxLength={120}
                    required
                  />
                </label>
                <SelectField name="type" label="Application type" />
                <label>
                  Date applied
                  <input name="appliedOn" type="date" required />
                </label>
                <SelectField name="stage" label="Stage" />
                <SelectField name="status" label="Status" />
                <button type="submit">
                  {saving ? 'Saving…' : 'Save application'}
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
          </section>
          <section
            className="panel"
            aria-labelledby="list-title"
            aria-busy={load.state === 'loading'}
          >
            <h2 id="list-title">Application list</h2>
            {load.state === 'loading' && (
              <p role="status">Loading applications…</p>
            )}
            {load.state === 'error' && (
              <div>
                <p className="error" role="alert">
                  {load.message}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setLoad({ state: 'loading' })
                    setRetryCount((count) => count + 1)
                  }}
                >
                  Retry
                </button>
              </div>
            )}
            {load.state === 'ready' &&
              (items.length ? (
                <ul className="application-list">
                  {items.map((item) => (
                    <li key={item.id}>
                      <strong>{item.role}</strong>
                      <span>
                        {item.company} · {item.type}
                      </span>
                      <span>
                        {item.stage} · {item.status}
                      </span>
                      <time dateTime={item.appliedOn}>{item.appliedOn}</time>
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Add your first application to get started.</p>
              ))}
          </section>
        </div>
      </main>
    </div>
  )
}

export default function App() {
  const { isLoaded, isSignedIn, getToken, userId } = useAuth()
  if (!isLoaded)
    return (
      <main className="signin" role="status">
        Checking your session…
      </main>
    )
  if (!isSignedIn) {
    return (
      <main className="signin">
        <h1>Application Tracker</h1>
        <SignIn routing="hash" />
      </main>
    )
  }
  return <Tracker key={userId} getToken={getToken} />
}
