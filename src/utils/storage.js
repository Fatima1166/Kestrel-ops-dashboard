// Persistence lives in the Python/SQLite backend (backend/app.py).
// Saves are debounced and flushed on logout/pagehide; after each save a
// localStorage ping (scoped per user) tells other tabs of the same account to re-pull.
import { api } from './api.js'

export const STATE_KEY = 'ops-dashboard-sync'
const EMPTY_STATE = { products: [], vendors: [], orders: [] }

export const syncKeyFor = (userId) => (userId != null ? `${STATE_KEY}:${userId}` : STATE_KEY)

export const loadState = (fallback) => fallback
export const fetchState = () => api('/api/state')
export const validState = (s) => Array.isArray(s?.products) && Array.isArray(s?.vendors) && Array.isArray(s?.orders)

let timer = null
let pending = null
let lastCallbacks = {}
let lastUserId = null

export const hasPendingSave = () => pending !== null

export function cancelPendingSave() {
  clearTimeout(timer)
  timer = null
  pending = null
}

function pingSync(userId) {
  try { localStorage.setItem(syncKeyFor(userId), String(Date.now())) } catch { /* ping is best-effort */ }
}

function writeSnapshot(state, { onSaved, onError, keepalive = false, userId = lastUserId } = {}) {
  return api('/api/state', { method: 'PUT', body: state, keepalive })
    .then(() => {
      pingSync(userId)
      onSaved?.()
      return true
    })
    .catch((err) => {
      onError?.(err)
      return false
    })
}

export function saveState(state, callbacks = {}, userId = null) {
  clearTimeout(timer)
  pending = state
  lastCallbacks = callbacks
  lastUserId = userId
  timer = setTimeout(() => {
    const snap = pending
    const cbs = lastCallbacks
    const uid = lastUserId
    timer = null
    pending = null
    if (snap) writeSnapshot(snap, { ...cbs, userId: uid })
  }, 250)
}

export function flushSave({ keepalive = false } = {}) {
  if (!pending) return Promise.resolve(true)
  const snap = pending
  const cbs = lastCallbacks
  const uid = lastUserId
  clearTimeout(timer)
  timer = null
  pending = null
  return writeSnapshot(snap, { ...cbs, keepalive, userId: uid })
}

export function clearState(userId = lastUserId) {
  cancelPendingSave()
  return api('/api/state', { method: 'PUT', body: EMPTY_STATE }).then(() => {
    pingSync(userId)
  })
}
