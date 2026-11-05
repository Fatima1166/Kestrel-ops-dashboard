import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useRef, useState } from 'react'
import { parseISO, setHours } from 'date-fns'
import { clearState, loadState, parseState, saveState, STATE_KEY } from '../utils/storage'
import { applyStockChanges, stockChangesFor } from '../utils/inventory'
import { dayProgress, liveMetrics } from '../utils/metrics'
import { formatDate } from '../utils/format.js'
import useNow from '../hooks/useNow.js'

const COLLECTION = { product: 'products', vendor: 'vendors', order: 'orders' }

// No seeded demo data: the app starts empty and everything is created at runtime
// through the CRUD pages (persisted in localStorage, restoreable across tabs).
const emptyState = { products: [], vendors: [], orders: [] }
const PREFIX = { product: 'p', vendor: 'v', order: 'ORD-' }

// Ids come from the current list, so the reducer stays pure and a restored
// snapshot can never hand out a duplicate id.
function nextId(list, prefix) {
  const max = list.reduce((m, x) => Math.max(m, parseInt(String(x.id).replace(/\D/g, ''), 10) || 0), 1000)
  return `${prefix}${max + 1}`
}

function reducer(state, action) {
  const key = COLLECTION[action.entity]
  switch (action.type) {
    case 'ADD': {
      const item = { ...action.payload, id: nextId(state[key], PREFIX[action.entity]) }
      const next = { ...state, [key]: [...state[key], item] }
      if (action.entity === 'order') next.products = applyStockChanges(state.products, stockChangesFor([item]))
      return next
    }
    case 'EDIT': {
      const before = state[key].find((x) => x.id === action.payload.id)
      const after = { ...before, ...action.payload }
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
        const item = { ...payload, id: nextId(list, PREFIX[action.entity]) }
        list = [...list, item]
        added.push(item)
      }
      const next = { ...state, [key]: list }
      if (action.entity === 'order') next.products = applyStockChanges(state.products, stockChangesFor(added))
      return next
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
  const [state, dispatch] = useReducer(reducer, emptyState, loadState)
  const [range, setRange] = useState(30)
  const [toast, setToast] = useState(null)
  const [changedAt, setChangedAt] = useState(() => Date.now())
  const timer = useRef()
  const latest = useRef(state)
  // The exact snapshot this tab last read or wrote, so the save effect and the
  // cross-tab listener can skip no-ops instead of ping-ponging updates.
  const persisted = useRef(JSON.stringify(state))

  const notify = useCallback((message, action) => {
    setToast({ message, id: Date.now(), action: action ?? null })
    clearTimeout(timer.current)
    // give the undo button a bit more time to be useful
    timer.current = setTimeout(() => setToast(null), action ? 6000 : 3000)
  }, [])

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
    const snapshot = JSON.stringify(state)
    if (snapshot === persisted.current) return
    persisted.current = snapshot
    saveState(state)
    setChangedAt(Date.now())
  }, [state])
  useEffect(() => () => clearTimeout(timer.current), [])

  // Another tab edited the data: adopt its snapshot so both windows show the same
  // live numbers instead of diverging until one of them reloads.
  useEffect(() => {
    const onStorage = (e) => {
      if (e.key !== STATE_KEY) return
      // Another tab cleared everything: the key was removed, so the payload is null.
      // Treat that as a reset instead of an unusable snapshot.
      if (e.newValue === null) {
        if (persisted.current === JSON.stringify(emptyState)) return
        persisted.current = JSON.stringify(emptyState)
        dispatch({ type: 'RESET' })
        setChangedAt(Date.now())
        notify('All data cleared from another tab')
        return
      }
      const next = parseState(e.newValue)
      if (!next) return
      const snapshot = JSON.stringify(next)
      if (snapshot === persisted.current) return
      persisted.current = snapshot
      dispatch({ type: 'RESTORE', payload: next })
      setChangedAt(Date.now())
      notify('Synced from another tab')
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [notify])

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
    clearState()
    dispatch({ type: 'RESET' })
    notify('All data cleared — start fresh by adding products, vendors and orders')
  }, [notify])

  const value = useMemo(
    () => ({
      ...state, dispatch, range, setRange,
      now, changedAt, dayPct, metrics,
      rangeLabel: metrics.rangeLabel,
      filteredOrders: metrics.orders,
      previousOrders: metrics.previousOrders,
      toast, notify, removeWithUndo, resetData,
    }),
    [state, range, now, changedAt, dayPct, metrics, toast, notify, removeWithUndo, resetData]
  )
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export const useData = () => useContext(DataContext)
