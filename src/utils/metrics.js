import { endOfDay, parseISO, startOfDay } from 'date-fns'
import { getSalesTrend, rangeWindow, summarize } from './chartData'

const at = (order) => parseISO(order.date)

// Percentage change against a previous figure. Returns null when there is no
// baseline, so callers can say "no prior period" instead of showing 0%.
export const pctChange = (value, previous) =>
  previous === 0 ? null : ((value - previous) / Math.abs(previous)) * 100

// Share of the calendar day that has elapsed: "today so far" is a partial number
// and is only honest when the UI can say how much of the day it covers.
export function dayProgress(now) {
  const start = startOfDay(now).getTime()
  const end = endOfDay(now).getTime()
  if (end <= start) return 100
  return Math.max(0, Math.min(100, ((now.getTime() - start) / (end - start)) * 100))
}

/**
 * Every live figure the dashboard shows, derived in one pass from one clock value.
 * `now` is the anchor: the window shifts when the day changes, and the totals move
 * the moment an order is added, edited or deleted, so no card can show a stale number.
 */
export function liveMetrics({ orders, products, range, now }) {
  const win = rangeWindow(range, now)
  const from = win.start.getTime()
  const to = win.end.getTime()
  const prevFrom = win.prevStart.getTime()
  const todayStart = startOfDay(now).getTime()
  const todayEnd = endOfDay(now).getTime()
  const inWindow = []
  const previous = []
  const todayOrders = []
  let soldUnits = 0

  for (const o of orders) {
    const d = at(o).getTime()
    const current = d >= from && d <= to
    if (current) inWindow.push(o)
    else if (d >= prevFrom && d < from) previous.push(o)
    if (d >= todayStart && d <= todayEnd) todayOrders.push(o)
    if (current && o.status === 'delivered') soldUnits += o.quantity
  }

  const cur = summarize(inWindow, products)
  const prev = summarize(previous, products)
  const today = summarize(todayOrders, products)
  const stockUnits = products.reduce((s, p) => s + (p.stock || 0), 0)

  return {
    window: win,
    rangeLabel: win.label,
    orders: inWindow,
    previousOrders: previous,
    todayOrders,
    cur,
    prev,
    today,
    trend: getSalesTrend(inWindow, products, range, now),
    derived: {
      aov: cur.delivered ? cur.sales / cur.delivered : 0,
      prevAov: prev.delivered ? prev.sales / prev.delivered : 0,
      marginPct: cur.sales ? (cur.netProfit / cur.sales) * 100 : 0,
      prevMarginPct: prev.sales ? (prev.netProfit / prev.sales) * 100 : 0,
      returnRate: cur.count ? (cur.returned / cur.count) * 100 : 0,
      prevReturnRate: prev.count ? (prev.returned / prev.count) * 100 : 0,
      soldUnits,
      stockUnits,
      // share of everything we have ever stocked that has shipped in this window
      sellThroughPct: soldUnits + stockUnits ? (soldUnits / (soldUnits + stockUnits)) * 100 : 0,
    },
  }
}
