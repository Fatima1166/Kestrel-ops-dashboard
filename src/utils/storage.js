// Persistence now lives in the Python/SQLite backend (backend/app.py).
// Saves are debounced; after each save a localStorage ping tells other tabs to re-pull.
import { api } from './api.js'

export const STATE_KEY = 'ops-dashboard-sync'

export const loadState = (fallback) => fallback
export const fetchState = () => api('/api/state')
export const validState = (s) => Array.isArray(s?.products) && Array.isArray(s?.vendors) && Array.isArray(s?.orders)

let timer
export function saveState(state) {
  clearTimeout(timer)
  timer = setTimeout(() => {
    api('/api/state', { method: 'PUT', body: state })
      .then(() => { try { localStorage.setItem(STATE_KEY, String(Date.now())) } catch { /* ping is best-effort */ } })
      .catch(() => { /* offline: next change retries with the full snapshot */ })
  }, 250)
}

export const clearState = () => {}
