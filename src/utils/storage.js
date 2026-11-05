// Edits are kept across refreshes in localStorage. Bump VERSION whenever the
// shape of the state changes: mismatched snapshots are dropped instead of loaded.
// Version 3 dropped the seeded demo data, so older snapshots are discarded.
export const STATE_KEY = 'ops-dashboard-state'
const KEY = STATE_KEY
const VERSION = 3

// Envelope guard: returns the state, or null when the payload is unusable.
function readEnvelope(raw) {
  try {
    const parsed = JSON.parse(raw)
    const s = parsed?.state
    if (parsed?.version !== VERSION || !Array.isArray(s?.products) || !Array.isArray(s?.vendors) || !Array.isArray(s?.orders)) return null
    return s
  } catch {
    return null
  }
}

export function loadState(fallback) {
  let raw = null
  try {
    raw = localStorage.getItem(KEY)
  } catch {
    return fallback
  }
  if (!raw) return fallback
  const s = readEnvelope(raw)
  if (!s) {
    clearState()
    return fallback
  }
  return s
}

// Cross-tab live sync receives the payload on the storage event instead of
// reading the store, so it needs the same validation on a raw string.
export const parseState = (raw) => (raw === null ? null : readEnvelope(raw))

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify({ version: VERSION, savedAt: new Date().toISOString(), state }))
  } catch {
    /* storage unavailable or full: app keeps working in memory */
  }
}

export function clearState() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* nothing to clean up */
  }
}
