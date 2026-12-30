import { format, parseISO } from 'date-fns'

export const formatCurrency = (n) => `Rs ${Math.round(n || 0).toLocaleString('en-US')}`

export function formatCompact(n) {
  const a = Math.abs(n)
  if (a >= 1e6) return `${(n / 1e6).toFixed(1)}M`
  if (a >= 1e3) return `${Math.round(n / 1e3)}k`
  return String(Math.round(n))
}

// Instagram-style compact KPI formatting: 950 -> "950", 1250 -> "1.3K",
// 125400 -> "125K", 1500000 -> "1.5M", 2400000000 -> "2.4B"
export function formatKpiCount(n) {
  const num = Number(n) || 0
  const sign = num < 0 ? '-' : ''
  const a = Math.abs(num)
  const trim = (v) => (v >= 100 ? String(Math.round(v)) : v.toFixed(1).replace(/\.0$/, ''))
  if (a >= 1e9) return `${sign}${trim(a / 1e9)}B`
  if (a >= 1e6) {
    const val = Number(trim(a / 1e6))
    return val >= 1000 ? `${sign}1B` : `${sign}${val}M`
  }
  if (a >= 1e3) {
    const val = Number(trim(a / 1e3))
    return val >= 1000 ? `${sign}1M` : `${sign}${val}K`
  }
  return `${sign}${Math.round(a).toLocaleString('en-US')}`
}

export function formatKpiCurrency(n) {
  const num = Number(n) || 0
  const sign = num < 0 ? '-' : ''
  return `${sign}Rs ${formatKpiCount(Math.abs(num))}`
}

export const formatDate = (iso, pattern = 'dd MMM yyyy') => format(typeof iso === 'string' ? parseISO(iso) : iso, pattern)
export const formatPercent = (n) => `${n.toFixed(1)}%`
export const truncate = (s, n) => (s.length > n ? `${s.slice(0, n - 1)}…` : s)

// "Updated 12s ago" style labels for the live indicators.
export function timeAgo(fromMs, nowMs = Date.now()) {
  const s = Math.max(0, Math.round((nowMs - fromMs) / 1000))
  if (s < 5) return 'just now'
  if (s < 60) return `${s}s ago`
  const m = Math.floor(s / 60)
  if (m < 60) return `${m}m ago`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}h ago`
  return `${Math.floor(h / 24)}d ago`
}

// Countdown label for "recalculated in", down to seconds while it is short.
export function formatDuration(ms) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  if (h) return `${h}h ${m}m`
  if (m) return `${m}m ${s}s`
  return `${s}s`
}
