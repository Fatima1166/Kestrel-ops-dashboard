import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { parseISO, setHours } from 'date-fns'
import { cancelPendingSave, clearState, fetchState, flushSave, hasPendingSave, loadState, saveState, syncKeyFor, validState } from '../utils/storage'
import { useAuth } from '../components/AuthGate.jsx'
import { applyStockChanges, stockChangesFor } from '../utils/inventory'
import { normalizeName } from '../utils/parse.js'
import { dayProgress, liveMetrics } from '../utils/metrics'
import { formatDate } from '../utils/format.js'
import useNow from '../hooks/useNow.js'

const COLLECTION = { product: 'products', vendor: 'vendors', order: 'orders' }

// No seeded demo data: the app starts empty and everything is created at runtime
// through the CRUD pages (persisted in SQLite via the Flask backend, synced across tabs).
const emptyState = { products: [], vendors: [], orders: [] }
const PREFIX = { product: 'p', vendor: 'v', order: 'ORD-' }

// Ids come from the current list, so the reducer stays pure and a restored
// snapshot can never hand out a duplicate id.
function nextId(list, prefix) {
  const max = list.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 1000)
  return `${prefix}${max + 1}`
}

// A combined file carries names, not ids, because the row a name points at may
// only be created in this same action. Matching is as forgiving as the parser's.
const byName = (list, name) => list.find((x) => normalizeName(x.name) === normalizeName(name))?.id ?? null

// Orders are stamped with the unit prices of the moment they are booked. Every
// figure downstream reads the snapshot, so editing a product price never edits
// history. A product that is gone keeps the prices already recorded.
function withPrices(order, products) {
  const p = products.find((x) => x.id === order.productId)
  if (!p) return order
  return { ...order, unitPrice: p.sellingPrice, unitCost: p.costPrice }
}

// Exported for tests: the reducer is the only place ids are minted, so the
// combined-import rules are worth pinning down without rendering the provider.
export function reducer(state, action) {
  const key = COLLECTION[action.entity]
  switch (action.type) {
    case 'ADD': {
      let item = { ...action.payload, id: nextId(state[key], PREFIX[action.entity]) }
      if (action.entity === 'order') item = withPrices(item, state.products)
      const next = { ...state, [key]: [...state[key], item] }
      if (action.entity === 'order') next.products = applyStockChanges(state.products, stockChangesFor([item]))
      return next
    }
    case 'EDIT': {
      const before = state[key].find((x) => x.id === action.payload.id)
      let after = { ...before, ...action.payload }
      // Re-stamp only when the order moved to a different product; the prices it
      // was booked at stay put for every other edit.
      if (action.entity === 'order' && after.productId !== before?.productId) after = withPrices(after, state.products)
      const next = { ...state, [key]: state[key].map((x) => (x.id === after.id ? after : x)) }
      if (action.entity === 'order' && before) {
        // undo what the old version did to stock, then apply the new version
        const changes = [...stockChangesFor([before], -1), ...stockChangesFor([after])]
        next.products = applyStockChanges(state.products, changes)
      }
      return next
    }
    case 'DELETE': {
      const next = { ...state, [key]: state[key].filter((x) => x.id !== action.id) }
      if (action.entity === 'product') {
        next.orders = state.orders.filter((o) => o.productId !== action.id)
        next.vendors = state.vendors.map((v) => ({ ...v, suppliedProductIds: v.suppliedProductIds.filter((p) => p !== action.id) }))
      }
      if (action.entity === 'vendor') {
        const gone = state.orders.filter((o) => o.vendorId === action.id)
        next.orders = state.orders.filter((o) => o.vendorId !== action.id)
        next.products = applyStockChanges(state.products, stockChangesFor(gone, -1))
      }
      if (action.entity === 'order') {
        const gone = state.orders.filter((o) => o.id === action.id)
        next.products = applyStockChanges(state.products, stockChangesFor(gone, -1))
      }
      return next
    }
    case 'IMPORT': {
      // Append a batch from a file import. ids are drawn one at a time from the
      // list as it grows, so a bulk add can never hand out a duplicate.
      let list = state[key]
      const added = []
      for (const payload of action.payload) {
        let item = { ...payload, id: nextId(list, PREFIX[action.entity]) }
        if (action.entity === 'order') item = withPrices(item, state.products)
        list = [...list, item]
        added.push(item)
      }
      const next = { ...state, [key]: list }
      if (action.entity === 'order') next.products = applyStockChanges(state.products, stockChangesFor(added))
      return next
    }
    case 'IMPORT_ALL': {
      // One file, three entities. Resolved in dependency order against the lists
      // as they grow, so a product created in this same action can be referenced.
      const { products = [], vendors = [], orders = [] } = action.payload
      let nextProducts = state.products
      for (const p of products) nextProducts = [...nextProducts, { ...p, id: nextId(nextProducts, PREFIX.product) }]
      let nextVendors = state.vendors
      for (const v of vendors) {
        const supplied = [...new Set((v.suppliedNames ?? []).map((n) => byName(nextProducts, n)).filter(Boolean))]
        nextVendors = [...nextVendors, { name: v.name, contact: v.contact, suppliedProductIds: supplied, id: nextId(nextVendors, PREFIX.vendor) }]
      }
      let nextOrders = state.orders
      const added = []
      for (const o of orders) {
        const productId = byName(nextProducts, o.productName)
        const vendorId = byName(nextVendors, o.vendorName)
        if (!productId || !vendorId) continue
        const item = {
          ...withPrices({ productId, vendorId, quantity: o.quantity, date: o.date, status: o.status }, nextProducts),
          id: nextId(nextOrders, PREFIX.order),
        }
        nextOrders = [...nextOrders, item]
        added.push(item)
      }
      return { products: applyStockChanges(nextProducts, stockChangesFor(added)), vendors: nextVendors, orders: nextOrders }
    }
    case 'RESTORE':
      return action.payload
    case 'RESET':
      return emptyState
    default:
      return state
  }
}

const DataContext = createContext(null)

export function DataProvider({ children }) {
  const auth = useAuth()
  const expireSession = auth?.expireSession
  const userId = auth?.user?.id ?? null
  const [state, dispatch] = useReducer(reducer, emptyState, loadState)
  const [hydrated, setHydrated] = useState(false)
  const [saveStatus, setSaveStatus] = useState('saved') // 'saved' | 'saving' | 'error'
  const [range, setRange] = useState(30)
  const [toast, setToast] = useState(null)
  const [changedAt, setChangedAt] = useState(() => Date.now())
  const timer = useRef()
  const latest = useRef(state)
  // The exact snapshot this tab last read or wrote, so the save effect and the
  // cross-tab listener can skip no-ops instead of ping-ponging updates.
  const persisted = useRef(JSON.stringify(state))
  const dirtyRef = useRef(false)

  const notify = useCallback((message, action) => {
    setToast({ message, id: Date.now(), action: action ?? null })
    clearTimeout(timer.current)
    // give the undo button a bit more time to be useful
    timer.current = setTimeout(() => setToast(null), action ? 6000 : 3000)
  }, [])

  const handleSaveError = useCallback(
    (err) => {
      if (err?.status === 401 && expireSession) {
        notify('Session expired — please sign in again')
        expireSession()
        return
      }
      setSaveStatus('error')
      notify('Could not save to database — changes are unsaved', {
        label: 'Retry',
        onClick: () => {
          setSaveStatus('saving')
          saveState(latest.current, {
            onSaved: () => { setSaveStatus('saved'); setChangedAt(Date.now()); notify('Saved to database') },
            onError: handleSaveError,
          }, userId)
          flushSave()
        },
      })
    },
    [expireSession, notify, userId]
  )

  const persistSnapshot = useCallback(
    (nextState) => {
      setSaveStatus('saving')
      saveState(nextState, {
        onSaved: () => setSaveStatus('saved'),
        onError: handleSaveError,
      }, userId)
    },
    [handleSaveError, userId]
  )

  const retrySave = useCallback(() => {
    setSaveStatus('saving')
    saveState(latest.current, {
      onSaved: () => { setSaveStatus('saved'); setChangedAt(Date.now()); notify('Saved to database') },
      onError: handleSaveError,
    }, userId)
    flushSave()
  }, [handleSaveError, notify, userId])

  // Live clock: the dashboard recalculates on this tick rather than at mount.
  const now = useNow(15000)
  // Window edges move only when the calendar day changes, so the tick itself does
  // not re-filter every order or replay the chart animations. The anchor is built
  // from the day string alone, which is what makes that memoisation safe.
  const dayKey = formatDate(now, 'yyyy-MM-dd')
  const anchor = useMemo(() => setHours(parseISO(dayKey), 12), [dayKey])
  const metrics = useMemo(
    () => liveMetrics({ orders: state.orders, products: state.products, range, now: anchor }),
    [state.orders, state.products, range, anchor]
  )
  const dayPct = useMemo(() => dayProgress(now), [now])

  useEffect(() => { latest.current = state }, [state])
  useEffect(() => {
    if (!hydrated) return
    const snapshot = JSON.stringify(state)
    if (snapshot === persisted.current) return
    dirtyRef.current = true
    persisted.current = snapshot
    persistSnapshot(state)
    setChangedAt(Date.now())
  }, [state, hydrated, persistSnapshot])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Flush any pending debounced write if the tab reloads or closes.
  useEffect(() => {
    const onPageHide = () => { flushSave({ keepalive: true }) }
    window.addEventListener('pagehide', onPageHide)
    return () => window.removeEventListener('pagehide', onPageHide)
  }, [])

  // Load the saved snapshot from the backend (SQLite) once the user is signed in.
  useEffect(() => {
    let live = true
    fetchState()
      .then((s) => {
        if (!live || dirtyRef.current || !validState(s)) return
        persisted.current = JSON.stringify(s)
        dispatch({ type: 'RESTORE', payload: s })
        setSaveStatus('saved')
      })
      .catch((err) => {
        if (!live) return
        if (err?.status === 401 && expireSession) {
          expireSession()
          return
        }
        setSaveStatus('error')
        notify('Could not load data from database')
      })
      .finally(() => {
        if (live) setHydrated(true)
      })
    return () => { live = false }
  }, [expireSession, notify])

  // Another tab saved: it pings through localStorage, this tab pulls the fresh snapshot.
  // Last-write-wins, offered with an Undo so the edits being replaced are one click away.
  useEffect(() => {
    const syncKey = syncKeyFor(userId)
    const onStorage = (e) => {
      if (e.key !== syncKey || hasPendingSave()) return
      const mine = latest.current
      fetchState()
        .then((next) => {
          if (hasPendingSave() || !validState(next)) return
          const snapshot = JSON.stringify(next)
          if (snapshot === persisted.current) return
          persisted.current = snapshot
          dispatch({ type: 'RESTORE', payload: next })
          setSaveStatus('saved')
          setChangedAt(Date.now())
          notify('Synced from another tab', {
            label: 'Undo',
            onClick: () => { dispatch({ type: 'RESTORE', payload: mine }); notify('Your version restored in every tab') },
          })
        })
        .catch(() => {})
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [notify, userId])

  const removeWithUndo = useCallback(
    (action, subject) => {
      const snapshot = latest.current
      dispatch(action)
      notify(`${subject} deleted`, {
        label: 'Undo',
        onClick: () => {
          dispatch({ type: 'RESTORE', payload: snapshot })
          notify(`${subject} restored`)
        },
      })
    },
    [notify]
  )

  const resetData = useCallback(() => {
    cancelPendingSave()
    persisted.current = JSON.stringify(emptyState)
    dirtyRef.current = true
    setSaveStatus('saving')
    dispatch({ type: 'RESET' })
    setChangedAt(Date.now())
    clearState(userId)
      .then(() => {
        setSaveStatus('saved')
        notify('All data cleared — start fresh by adding products, vendors and orders')
      })
      .catch(handleSaveError)
  }, [notify, handleSaveError, userId])

  const value = useMemo(
    () => ({
      ...state, dispatch, range, setRange,
      now, changedAt, dayPct, metrics,
      hydrated, saveStatus, retrySave,
      rangeLabel: metrics.rangeLabel,
      filteredOrders: metrics.orders,
      previousOrders: metrics.previousOrders,
      toast, notify, removeWithUndo, resetData,
    }),
    [state, range, now, changedAt, dayPct, metrics, hydrated, saveStatus, retrySave, toast, notify, removeWithUndo, resetData]
  )
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export const useData = () => useContext(DataContext)
