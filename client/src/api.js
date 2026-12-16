export async function applicationRequest(
  getToken,
  { method = 'GET', details, id, signal } = {},
) {
  const token = await getToken()
  if (!token) throw new Error('Your session ended. Sign in to continue.')

  const path = id
    ? `/api/applications/${encodeURIComponent(id)}`
    : '/api/applications'
  const response = await fetch(path, {
    method,
    signal,
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
      ...(details && { 'Content-Type': 'application/json' }),
    },
    body: details ? JSON.stringify(details) : undefined,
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
