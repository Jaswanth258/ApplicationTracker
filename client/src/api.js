async function authenticatedFetch(
  getToken,
  path,
  { method = 'GET', body, signal, headers } = {},
) {
  const token = await getToken()
  if (!token) throw new Error('Your session ended. Sign in to continue.')

  return fetch(path, {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...headers,
    },
    body,
  })
}

async function authenticatedRequest(getToken, path, options) {
  const response = await authenticatedFetch(getToken, path, options)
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

export async function resumePdfRequest(getToken, id) {
  const response = await authenticatedFetch(
    getToken,
    `/api/resumes/${encodeURIComponent(id)}/download`,
    { headers: { Accept: 'application/pdf, application/json' } },
  )
  if (!response.ok) {
    const result = await response.json().catch(() => null)
    throw new Error(result?.error ?? 'Could not open the resume.')
  }
  if (response.headers.get('Content-Type') !== 'application/pdf') {
    throw new Error('The server did not return a PDF.')
  }
  return response.blob()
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
