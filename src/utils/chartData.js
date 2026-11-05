import { endOfDay, format, parseISO, startOfDay, subDays } from 'date-fns'

const byId = (list) => Object.fromEntries(list.map((x) => [x.id, x]))

export function calc(order, product) {
  const sales = product ? order.quantity * product.sellingPrice : 0
  const cost = product ? order.quantity * product.costPrice : 0
  return { sales, cost, profit: sales - cost }
}

// Metric rules (shared by the KPI cards, charts and reports):
//   delivered -> realized revenue and cost
//   pending   -> booked but not shipped, tracked as `pipeline`, never in `sales`
//   returned  -> no revenue; the cost of goods is written off as loss (units go back to stock)
//   netProfit -> delivered profit minus the written-off cost of returns
export function summarize(orders, products) {
  const pm = byId(products)
  const t = {
    count: orders.length, delivered: 0, pending: 0, returned: 0,
    sales: 0, pipeline: 0, cost: 0, grossProfit: 0, returnedCost: 0, loss: 0, netProfit: 0,
  }
  for (const o of orders) {
    const p = pm[o.productId]
    if (!p) continue
    const { sales, cost, profit } = calc(o, p)
    if (o.status === 'returned') { t.returned++; t.returnedCost += cost; continue }
    if (o.status === 'pending') { t.pending++; t.pipeline += sales; continue }
    t.delivered++
    t.sales += sales
    t.cost += cost
    t.grossProfit += profit
    if (profit < 0) t.loss += -profit
  }
  t.loss += t.returnedCost
  t.netProfit = t.grossProfit - t.returnedCost
  return t
}

// Daily series for the trend chart and the KPI sparklines. Per-day totals use the
// same rules as summarize(), so a sparkline and its KPI never disagree.
// `now` defaults to the current time; callers on a ticking clock pass their anchor
// so the buckets line up with the window they were filtered with.
export function getSalesTrend(orders, products, range, now = new Date()) {
  const pm = byId(products)
  const days = new Map()
  for (let i = range - 1; i >= 0; i--) {
    const key = format(subDays(startOfDay(now), i), 'yyyy-MM-dd')
    days.set(key, { date: key, sales: 0, cost: 0, profit: 0, pipeline: 0, loss: 0, count: 0 })
  }
  for (const o of orders) {
    const row = days.get(format(parseISO(o.date), 'yyyy-MM-dd'))
    if (!row) continue
    row.count++
    const p = pm[o.productId]
    if (!p) continue
    const c = calc(o, p)
    if (o.status === 'returned') {
      row.cost += c.cost
      row.profit -= c.cost
      row.loss += c.cost
      continue
    }
    if (o.status === 'pending') {
      row.pipeline += c.sales
      continue
    }
    row.sales += c.sales
    row.cost += c.cost
    row.profit += c.profit
    if (c.profit < 0) row.loss += -c.profit
  }
  return [...days.values()]
}

// Delivered orders only, so chart revenue matches the "Total Sales" KPI.
function groupByProduct(orders, products) {
  const pm = byId(products)
  const g = {}
  for (const o of orders) {
    const p = pm[o.productId]
    if (!p || o.status !== 'delivered') continue
    const c = calc(o, p)
    g[p.id] ??= { name: p.name, revenue: 0, profit: 0 }
    g[p.id].revenue += c.sales
    g[p.id].profit += c.profit
  }
  return Object.values(g)
}

export const getProfitByProduct = (orders, products) =>
  groupByProduct(orders, products).sort((a, b) => b.revenue - a.revenue).slice(0, 8).sort((a, b) => b.profit - a.profit)

export const getTopProducts = (orders, products, limit = 5) =>
  groupByProduct(orders, products).sort((a, b) => b.revenue - a.revenue).slice(0, limit)

export function getSalesByVendor(orders, products, vendors) {
  const pm = byId(products)
  const vm = byId(vendors)
  const g = {}
  for (const o of orders) {
    if (o.status !== 'delivered' || !vm[o.vendorId]) continue
    g[o.vendorId] = (g[o.vendorId] || 0) + calc(o, pm[o.productId]).sales
  }
  return Object.entries(g).map(([id, value]) => ({ name: vm[id].name, value })).sort((a, b) => b.value - a.value)
}

export function getOrderStatus(orders) {
  const n = (s) => orders.filter((o) => o.status === s).length
  return [
    { name: 'Delivered', value: n('delivered') },
    { name: 'Pending', value: n('pending') },
    { name: 'Returned', value: n('returned') },
  ]
}

// The window the dashboard/KPIs cover, shown next to the period control. Passing
// `now` keeps the window and every derived figure on the same clock tick.
export function rangeWindow(range, now = new Date()) {
  return {
    label: `${format(subDays(startOfDay(now), range - 1), 'dd MMM yyyy')} - ${format(now, 'dd MMM yyyy')}`,
    start: startOfDay(subDays(now, range - 1)),
    prevStart: startOfDay(subDays(now, range * 2 - 1)),
    end: endOfDay(now),
  }
}

const round2 = (n) => Math.round((n || 0) * 100) / 100

// Trailing moving average over a fixed window. Emits `null` for the first
// (window - 1) points so the line visibly starts only once it has enough data
// instead of smoothing the leading days with fewer samples.
export function withMovingAverage(rows, { key = 'sales', window = 7, out = 'ma' } = {}) {
  return rows.map((row, i) => {
    if (i < window - 1) return { ...row, [out]: null }
    let sum = 0
    for (let j = i - window + 1; j <= i; j++) sum += rows[j][key]
    return { ...row, [out]: round2(sum / window) }
  })
}

// Per-product rollup that powers the analytics charts (margin scatter,
// days-to-stockout, return rate, Pareto). One pass, every number derived from
// the same delivered/pending/returned rules as summarize() so nothing drifts.
// `days` is the length of the selected window, used for the sell-rate.
export function getProductAnalytics(orders, products, days = 30) {
  const pm = byId(products)
  const g = new Map()
  for (const p of products) {
    g.set(p.id, {
      id: p.id, name: p.name, stock: p.stock,
      delivered: 0, deliveredUnits: 0, returned: 0, pending: 0,
      sales: 0, cogs: 0, grossProfit: 0,
    })
  }
  for (const o of orders) {
    const row = g.get(o.productId)
    if (!row) continue
    if (o.status === 'pending') { row.pending++; continue }
    const c = calc(o, pm[o.productId])
    if (o.status === 'returned') { row.returned++; continue }
    row.delivered++
    row.deliveredUnits += o.quantity
    row.sales += c.sales
    row.cogs += c.cost
    row.grossProfit += c.profit
  }
  return [...g.values()].map((row) => {
    const fulfilled = row.delivered + row.returned
    const avgDailyUnits = days > 0 ? row.deliveredUnits / days : 0
    return {
      ...row,
      marginPct: row.sales > 0 ? round2((row.grossProfit / row.sales) * 100) : 0,
      returnRate: fulfilled > 0 ? round2((row.returned / fulfilled) * 100) : 0,
      avgDailyUnits: round2(avgDailyUnits),
      // null when the product has not sold in the window (cannot project runway)
      daysToStockout: avgDailyUnits > 0 ? round2(row.stock / avgDailyUnits) : null,
    }
  })
}

// Products with at least one fulfilled (delivered or returned) order, ranked by
// how often they come back. Powers the return-rate chart on the dashboard.
export function getReturnRateByProduct(orders, products, days = 30) {
  return getProductAnalytics(orders, products, days)
    .filter((r) => r.delivered + r.returned > 0)
    .map((r) => ({ name: r.name, returnRate: r.returnRate, returned: r.returned, delivered: r.delivered }))
    .sort((a, b) => b.returnRate - a.returnRate)
    .slice(0, 8)
}

// Pareto / ABC: products ranked by delivered revenue with the running share.
// A = first 80% of revenue, B = up to 95%, C = the long tail.
export function getPareto(orders, products, days = 30) {
  const rows = getProductAnalytics(orders, products, days)
    .filter((r) => r.sales > 0)
    .sort((a, b) => b.sales - a.sales)
  const total = rows.reduce((s, r) => s + r.sales, 0)
  let cum = 0
  return rows.map((r) => {
    cum += r.sales
    const cumulativePct = total > 0 ? round2((cum / total) * 100) : 0
    return {
      name: r.name,
      sales: r.sales,
      count: r.delivered,
      share: total > 0 ? round2((r.sales / total) * 100) : 0,
      cumulativePct,
      abc: cumulativePct <= 80 ? 'A' : cumulativePct <= 95 ? 'B' : 'C',
    }
  })
}
