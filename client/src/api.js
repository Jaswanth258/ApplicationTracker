async function authenticatedRequest(
  getToken,
  path,
  { method = 'GET', body, signal, headers } = {},
) {
  const token = await getToken()
  if (!token) throw new Error('Your session ended. Sign in to continue.')

  const response = await fetch(path, {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    body,
  })
  const result = await response.json().catch(() => null)
  if (!response.ok || !result) {
    throw new Error(
      result?.fields?.[0]?.message ??
        result?.error ??
        'Could not reach the API.',
    )
  }
  return result
}

export function applicationRequest(
  getToken,
  { method, details, id, signal } = {},
) {
  const path = id
    ? `/api/applications/${encodeURIComponent(id)}`
    : '/api/applications'
  return authenticatedRequest(getToken, path, {
    method,
    signal,
    body: details ? JSON.stringify(details) : undefined,
    headers: details ? { 'Content-Type': 'application/json' } : undefined,
  })
}

export function resumeRequest(getToken, { form, signal } = {}) {
  return authenticatedRequest(getToken, '/api/resumes', {
    method: form ? 'POST' : 'GET',
    body: form,
    signal,
  })
}
