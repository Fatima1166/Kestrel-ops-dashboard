// Thin JSON client for the Flask backend (cookie session, same origin).
export async function api(path, { method = 'GET', body, keepalive = false } = {}) {
  const payload = body !== undefined ? JSON.stringify(body) : undefined
  const res = await fetch(path, {
    method,
    credentials: 'same-origin',
    keepalive: Boolean(keepalive && payload && payload.length < 60000),
    headers: payload !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: payload,
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`)
    err.status = res.status
    throw err
  }
  return data
}
