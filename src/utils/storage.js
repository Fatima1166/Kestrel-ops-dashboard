// Persistence lives in the Python/SQLite backend (backend/app.py).
// Saves are debounced and flushed on logout/pagehide; after each save a
// localStorage ping tells other tabs to re-pull.
import { api } from './api.js'

export const STATE_KEY = 'ops-dashboard-sync'
const EMPTY_STATE = { products: [], vendors: [], orders: [] }

export const loadState = (fallback) => fallback
export const fetchState = () => api('/api/state')
export const validState = (s) => Array.isArray(s?.products) && Array.isArray(s?.vendors) && Array.isArray(s?.orders)

let timer = null
let pending = null
let lastCallbacks = {}

export const hasPendingSave = () => pending !== null

export function cancelPendingSave() {
  clearTimeout(timer)
  timer = null
  pending = null
}

function writeSnapshot(state, { onSaved, onError, keepalive = false } = {}) {
  return api('/api/state', { method: 'PUT', body: state, keepalive })
    .then(() => {
      try { localStorage.setItem(STATE_KEY, String(Date.now())) } catch { /* ping is best-effort */ }
      onSaved?.()
      return true
    })
    .catch((err) => {
      onError?.(err)
      return false
    })
}

export function saveState(state, callbacks = {}) {
  clearTimeout(timer)
  pending = state
  lastCallbacks = callbacks
  timer = setTimeout(() => {
    const snap = pending
    const cbs = lastCallbacks
    timer = null
    pending = null
    if (snap) writeSnapshot(snap, cbs)
  }, 250)
}

export function flushSave({ keepalive = false } = {}) {
  if (!pending) return Promise.resolve(true)
  const snap = pending
  const cbs = lastCallbacks
  clearTimeout(timer)
  timer = null
  pending = null
  return writeSnapshot(snap, { ...cbs, keepalive })
}

export function clearState() {
  cancelPendingSave()
  return api('/api/state', { method: 'PUT', body: EMPTY_STATE }).then(() => {
    try { localStorage.setItem(STATE_KEY, String(Date.now())) } catch { /* ping is best-effort */ }
  })
}
