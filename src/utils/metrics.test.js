import { describe, expect, it } from 'vitest'
import { addDays, addHours, endOfDay, startOfDay, subDays } from 'date-fns'
import { dayProgress, liveMetrics, pctChange } from './metrics.js'

const products = [
  { id: 'p1', name: 'Alpha', costPrice: 100, sellingPrice: 150, stock: 10 },
  { id: 'p2', name: 'Beta', costPrice: 100, sellingPrice: 80, stock: 4 }, // sells below cost
]

// A fixed local noon keeps every window edge predictable.
const NOW = new Date(2026, 10, 5, 12, 0, 0)
const mk = (id, over) => ({ id, productId: 'p1', vendorId: 'v1', quantity: 2, status: 'delivered', date: NOW.toISOString(), ...over })

// range 7 -> current 30 Oct 00:00 .. 05 Nov 23:59, previous 23 Oct 00:00 .. 29 Oct
const ORDERS = [
  mk('A', {}), //                                            today, delivered  +300 sales / +100 profit
  mk('B', { date: subDays(NOW, 8).toISOString() }), //        previous window   +300 sales
  mk('C', { productId: 'p2', quantity: 5, status: 'pending', date: subDays(NOW, 12).toISOString() }), // previous pipeline 400
  mk('D', { quantity: 1, status: 'returned', date: subDays(NOW, 3).toISOString() }), // current: 100 COGS written off
  mk('E', { productId: 'p2', quantity: 3, date: NOW.toISOString() }), // today: 240 sales at a 60 loss
  mk('F', { quantity: 4, date: addDays(NOW, 3).toISOString() }), // future: never counted
  mk('G', { quantity: 9, date: subDays(NOW, 20).toISOString() }), // outside both windows
]

const metrics = () => liveMetrics({ orders: ORDERS, products, range: 7, now: NOW })

describe('pctChange', () => {
  it('measures movement against the baseline', () => {
    expect(pctChange(150, 100)).toBe(50)
    expect(pctChange(50, 100)).toBe(-50)
  })

  it('has no percentage to report without a baseline', () => {
    expect(pctChange(10, 0)).toBeNull()
  })

  it('uses the absolute baseline so a recovering loss reads as an improvement', () => {
    expect(pctChange(-60, -100)).toBe(40)
  })
})

describe('dayProgress', () => {
  it('is half elapsed at noon', () => {
    expect(dayProgress(NOW)).toBeCloseTo(50, 0)
  })

  it('spans the whole day from midnight to midnight', () => {
    expect(dayProgress(startOfDay(NOW))).toBe(0)
    expect(dayProgress(endOfDay(NOW))).toBe(100)
  })

  it('keeps rising through the day so the live bar never jumps back', () => {
    expect(dayProgress(addHours(NOW, 6))).toBeCloseTo(75, 0)
    expect(dayProgress(addHours(NOW, 11))).toBeGreaterThan(dayProgress(addHours(NOW, 6)))
  })
})

describe('liveMetrics windowing', () => {
  it('splits orders into the current and the previous window', () => {
    const m = metrics()
    expect(m.orders.map((o) => o.id)).toEqual(['A', 'D', 'E'])
    expect(m.previousOrders.map((o) => o.id)).toEqual(['B', 'C'])
    expect(m.rangeLabel).toBe('30 Oct 2026 - 05 Nov 2026')
  })

  it('keeps future and long-past orders out of every total', () => {
    const m = metrics()
    expect(m.orders.some((o) => o.id === 'F')).toBe(false)
    expect(m.previousOrders.some((o) => o.id === 'G')).toBe(false)
    expect(m.todayOrders.map((o) => o.id)).toEqual(['A', 'E'])
  })

  it('summarises the window with the delivered-only rules', () => {
    const { cur } = metrics()
    expect(cur).toMatchObject({
      count: 3, delivered: 2, pending: 0, returned: 1,
      sales: 540, cost: 500, grossProfit: 40, returnedCost: 100, netProfit: -60, loss: 160, pipeline: 0,
    })
  })

  it('isolates today so the live bar can be honest about a partial day', () => {
    const { today } = metrics()
    expect(today).toMatchObject({ count: 2, delivered: 2, sales: 540, netProfit: 40 })
  })
})

describe('liveMetrics derived figures', () => {
  it('derives averages and rates from the same pass', () => {
    const { derived } = metrics()
    expect(derived.aov).toBe(270) // 540 / 2 delivered
    expect(derived.prevAov).toBe(300) // 300 / 1
    expect(derived.marginPct).toBeCloseTo(-11.11, 2) // -60 / 540
    expect(derived.prevMarginPct).toBeCloseTo(33.33, 2)
    expect(derived.returnRate).toBeCloseTo(33.33, 2) // 1 of 3
    expect(derived.prevReturnRate).toBe(0)
  })

  it('counts shipped units against what is still on the shelf', () => {
    const { derived } = metrics()
    expect(derived.soldUnits).toBe(5) // A 2 + E 3 delivered in the window
    expect(derived.stockUnits).toBe(14)
    expect(derived.sellThroughPct).toBeCloseTo((5 / 19) * 100, 4)
  })

  it('reads the daily buckets that feed the trend chart and the sparklines', () => {
    const m = metrics()
    expect(m.trend).toHaveLength(7)
    expect(m.trend[6]).toMatchObject({ date: '2026-11-05', sales: 540, profit: 40, loss: 60, count: 2 })
    expect(m.trend[0].date).toBe('2026-10-30')
  })
})

describe('liveMetrics recalculation', () => {
  it('moves the numbers the moment an order is added', () => {
    const before = metrics()
    const after = liveMetrics({
      orders: [...ORDERS, mk('H', { productId: 'p1', quantity: 10, date: NOW.toISOString() })],
      products,
      range: 7,
      now: NOW,
    })
    expect(after.cur.sales).toBe(before.cur.sales + 1500)
    expect(after.today.count).toBe(before.today.count + 1)
    expect(after.derived.aov).toBeGreaterThan(before.derived.aov)
    expect(after.prev.sales).toBe(before.prev.sales)
  })

  it('leaves the input arrays untouched', () => {
    const snapshot = JSON.stringify(ORDERS)
    metrics()
    expect(JSON.stringify(ORDERS)).toBe(snapshot)
  })

  it('rolls the window and the today bucket over at midnight', () => {
    const nextDay = new Date(2026, 10, 6, 0, 30, 0)
    const m = liveMetrics({ orders: ORDERS, products, range: 7, now: nextDay })
    expect(m.rangeLabel).toBe('31 Oct 2026 - 06 Nov 2026')
    expect(m.orders.map((o) => o.id)).toEqual(['A', 'D', 'E'])
    expect(m.today.count).toBe(0) // yesterday is not today any more
  })

  it('reports zeros instead of NaN when nothing has been recorded', () => {
    const m = liveMetrics({ orders: [], products, range: 7, now: NOW })
    expect(m.cur).toMatchObject({ count: 0, sales: 0, netProfit: 0 })
    expect(m.derived).toMatchObject({ aov: 0, marginPct: 0, returnRate: 0, sellThroughPct: 0 })
    expect(pctChange(m.cur.sales, m.prev.sales)).toBeNull()
  })

  it('survives orders whose product was deleted', () => {
    const m = liveMetrics({ orders: [...ORDERS, mk('Z', { productId: 'gone' })], products, range: 7, now: NOW })
    expect(m.cur.count).toBe(4) // still counted as an order
    expect(m.cur.sales).toBe(540) // but contributes no money
  })
})

// The five cards read cur, their sparklines read trend. Two code paths, one set of
// definitions: if a rule is changed in summarize() but not in getSalesTrend(), the
// card and the line under it start telling different stories on the same screen.
describe('each card agrees with its own sparkline', () => {
  const m = metrics()
  const sum = (key) => m.trend.reduce((s, d) => s + d[key], 0)

  it('totals the same money over the daily buckets', () => {
    expect(sum('sales')).toBe(m.cur.sales)
    expect(sum('pipeline')).toBe(m.cur.pipeline)
    expect(sum('loss')).toBe(m.cur.loss)
    expect(sum('profit')).toBe(m.cur.netProfit) // returned COGS is charged per day too
  })

  it('counts the same orders', () => {
    expect(sum('count')).toBe(m.cur.count)
  })

  it('splits the Orders card into statuses that add up to it', () => {
    expect(m.cur.delivered + m.cur.pending + m.cur.returned).toBe(m.cur.count)
  })

  it('derives every unit-economics stat from the numbers the cards show', () => {
    const { cur, derived } = m
    expect(derived.aov).toBeCloseTo(cur.sales / cur.delivered, 6)
    expect(derived.marginPct).toBeCloseTo((cur.netProfit / cur.sales) * 100, 6)
    expect(derived.returnRate).toBeCloseTo((cur.returned / cur.count) * 100, 6)
    const shipped = m.orders.filter((o) => o.status === 'delivered').reduce((s, o) => s + o.quantity, 0)
    const stocked = products.reduce((s, p) => s + p.stock, 0)
    expect(derived.soldUnits).toBe(shipped)
    expect(derived.stockUnits).toBe(stocked)
    expect(derived.sellThroughPct).toBeCloseTo((shipped / (shipped + stocked)) * 100, 6)
  })
})
