import { SignIn, UserButton, useAuth } from '@clerk/react'
import { useEffect, useRef, useState } from 'react'
import { applicationRequest } from './api.js'
import { emptyFilters, filterApplications } from './filters.js'
import ResumeUploads from './ResumeUploads.jsx'
import OpenResumeButton from './OpenResumeButton.jsx'
import { useResumeVersions } from './useResumeVersions.js'

const options = {
  type: ['Internship', 'Job'],
  stage: ['Applied', 'Assessment', 'Interview'],
  status: ['In progress', 'Offer received', 'Rejected', 'Withdrawn'],
}

function SelectField({ name, label, defaultValue }) {
  const id = `application-${name}`
  return (
    <div className="select-field">
      <label htmlFor={id}>{label}</label>
      <select id={id} name={name} defaultValue={defaultValue}>
        {options[name].map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </div>
  )
}

function ApplicationFilters({ filters, onChange }) {
  function update(event) {
    onChange({ ...filters, [event.target.name]: event.target.value })
  }

  return (
    <div className="filters" role="group" aria-label="Application filters">
      <label className="filter-search">
        Search applications
        <input
          name="query"
          type="search"
          value={filters.query}
          onChange={update}
          placeholder="Company or role"
        />
      </label>
      <div className="filter-options">
        {[
          ['type', 'Type', 'All types'],
          ['stage', 'Stage', 'All stages'],
          ['status', 'Status', 'All statuses'],
        ].map(([name, label, all]) => (
          <div className="select-field" key={name}>
            <label htmlFor={`filter-${name}`}>{label}</label>
            <select
              id={`filter-${name}`}
              name={name}
              value={filters[name]}
              onChange={update}
            >
              <option value="">{all}</option>
              {options[name].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
          </div>
        ))}
      </div>
      <button
        type="button"
        className="secondary"
        disabled={!Object.values(filters).some(Boolean)}
        onClick={() => onChange(emptyFilters)}
      >
        Clear filters
      </button>
    </div>
  )
}

function Tracker({ getToken }) {
  const [items, setItems] = useState([])
  const [load, setLoad] = useState({ state: 'loading' })
  const [retryCount, setRetryCount] = useState(0)
  const [saving, setSaving] = useState(false)
  const [notice, setNotice] = useState(null)
  const [editing, setEditing] = useState(null)
  const [selectedResumeId, setSelectedResumeId] = useState('')
  const [filters, setFilters] = useState(emptyFilters)
  const formRef = useRef(null)
  const visibleItems = filterApplications(items, filters)
  const resumeVersions = useResumeVersions(getToken)
  const resumeLabels = new Map(
    resumeVersions.items.map(({ id, label }) => [id, label]),
  )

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

  useEffect(() => {
    if (editing) formRef.current.elements.namedItem('company').focus()
  }, [editing])

  function selectApplication(application) {
    setEditing(application)
    setSelectedResumeId(application?.resumeId ?? '')
    setNotice(null)
  }

  async function save(event) {
    event.preventDefault()
    const form = event.currentTarget
    const fields = Array.from(new FormData(form), ([field, value]) => [
      field,
      field === 'resumeId' ? value || null : value.trim(),
    ])
    const details = Object.fromEntries(
      editing
        ? fields.filter(([field, value]) => editing[field] !== value)
        : fields,
    )
    if (editing && Object.keys(details).length === 0) {
      setNotice({
        message: 'Change at least one application field.',
        isError: true,
      })
      return
    }
    setSaving(true)
    setNotice(null)
    try {
      const { application } = await applicationRequest(getToken, {
        method: editing ? 'PATCH' : 'POST',
        id: editing?.id,
        details,
      })
      if (editing) {
        setItems((current) =>
          current.map((item) =>
            item.id === application.id ? application : item,
          ),
        )
        setEditing(null)
        setNotice({ message: 'Application updated.' })
      } else {
        setItems((current) => [application, ...current])
        form.reset()
        setNotice({ message: 'Application saved.' })
      }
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
            <h2 id="form-title">
              {editing ? 'Edit application' : 'Add an application'}
            </h2>
            <form key={editing?.id ?? 'new'} ref={formRef} onSubmit={save}>
              <fieldset disabled={saving || load.state !== 'ready'}>
                <label>
                  Company
                  <input
                    name="company"
                    defaultValue={editing?.company}
                    autoComplete="organization"
                    maxLength={120}
                    required
                  />
                </label>
                <label>
                  Role
                  <input
                    name="role"
                    defaultValue={editing?.role}
                    autoComplete="organization-title"
                    maxLength={120}
                    required
                  />
                </label>
                <SelectField
                  name="type"
                  label="Application type"
                  defaultValue={editing?.type}
                />
                <label>
                  Date applied
                  <input
                    name="appliedOn"
                    type="date"
                    defaultValue={editing?.appliedOn}
                    required
                  />
                </label>
                <SelectField
                  name="stage"
                  label="Stage"
                  defaultValue={editing?.stage}
                />
                <SelectField
                  name="status"
                  label="Status"
                  defaultValue={editing?.status}
                />
                {editing && (
                  <div className="select-field">
                    <label htmlFor="application-resume">Resume version</label>
                    <select
                      id="application-resume"
                      name="resumeId"
                      value={selectedResumeId}
                      onChange={(event) =>
                        setSelectedResumeId(event.target.value)
                      }
                      disabled={
                        resumeVersions.loading ||
                        Boolean(resumeVersions.loadError)
                      }
                    >
                      <option value="">No resume linked</option>
                      {editing.resumeId &&
                        !resumeLabels.has(editing.resumeId) && (
                          <option value={editing.resumeId}>
                            Linked version unavailable
                          </option>
                        )}
                      {resumeVersions.items.map(({ id, label }) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                )}
                <div className="form-actions">
                  <button type="submit">
                    {saving
                      ? 'Saving…'
                      : editing
                        ? 'Save changes'
                        : 'Save application'}
                  </button>
                  {editing && (
                    <button
                      type="button"
                      className="secondary"
                      onClick={() => selectApplication(null)}
                    >
                      Cancel edit
                    </button>
                  )}
                </div>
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
                <>
                  <ApplicationFilters filters={filters} onChange={setFilters} />
                  {visibleItems.length ? (
                    <ul className="application-list">
                      {visibleItems.map((item) => (
                        <li key={item.id}>
                          <div className="application-details">
                            <strong>{item.role}</strong>
                            <span>
                              {item.company} · {item.type}
                            </span>
                            <span>
                              {item.stage} · {item.status}
                            </span>
                            <time dateTime={item.appliedOn}>
                              {item.appliedOn}
                            </time>
                            {item.resumeId && !resumeVersions.loading && (
                              <div className="linked-resume">
                                <span>
                                  Resume:{' '}
                                  {resumeLabels.get(item.resumeId) ??
                                    'Linked version unavailable'}
                                </span>
                                {resumeLabels.has(item.resumeId) && (
                                  <OpenResumeButton
                                    id={item.resumeId}
                                    label={resumeLabels.get(item.resumeId)}
                                    getToken={getToken}
                                  />
                                )}
                              </div>
                            )}
                          </div>
                          <button
                            type="button"
                            className="secondary"
                            aria-label={`Edit ${item.role} at ${item.company}`}
                            disabled={saving || editing !== null}
                            onClick={() => selectApplication(item)}
                          >
                            Edit
                          </button>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p role="status">
                      No applications match your search and filters.
                    </p>
                  )}
                </>
              ) : (
                <p>Add your first application to get started.</p>
              ))}
          </section>
        </div>
        <ResumeUploads getToken={getToken} {...resumeVersions} />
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
