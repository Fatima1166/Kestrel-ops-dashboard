import { describe, expect, it } from 'vitest'
import { endOfDay, format, parseISO, startOfDay, subDays } from 'date-fns'
import {
  calc,
  getPareto,
  getProductAnalytics,
  getOrderStatus,
  getProfitByProduct,
  getReturnRateByProduct,
  getSalesByVendor,
  getSalesTrend,
  getTopProducts,
  rangeWindow,
  summarize,
} from './chartData.js'

const products = [
  { id: 'p1', name: 'Alpha', costPrice: 100, sellingPrice: 150, stock: 10 },
  { id: 'p2', name: 'Beta', costPrice: 100, sellingPrice: 80, stock: 10 }, // sells below cost
  { id: 'p3', name: 'Gamma', costPrice: 50, sellingPrice: 90, stock: 10 },
]
const vendors = [
  { id: 'v1', name: 'Vendor One' },
  { id: 'v2', name: 'Vendor Two' },
]

const daysAgo = (n) => subDays(new Date(), n).toISOString()
const order = (over = {}) => ({
  id: 'o1',
  productId: 'p1',
  vendorId: 'v1',
  quantity: 2,
  status: 'delivered',
  date: daysAgo(1),
  ...over,
})

describe('calc', () => {
  it('multiplies quantity by the product prices', () => {
    expect(calc(order({ quantity: 3 }), products[0])).toEqual({ sales: 450, cost: 300, profit: 150 })
  })

  it('returns zeros when the product is gone', () => {
    expect(calc(order(), undefined)).toEqual({ sales: 0, cost: 0, profit: 0 })
  })

  it('reads the prices recorded on the order, so repricing cannot rewrite history', () => {
    expect(calc(order({ quantity: 2, unitPrice: 120, unitCost: 90 }), products[0])).toEqual({ sales: 240, cost: 180, profit: 60 })
  })

  it('falls back to the catalogue when an older row carries no snapshot', () => {
    expect(calc(order({ quantity: 2, unitPrice: undefined }), products[0])).toEqual({ sales: 300, cost: 200, profit: 100 })
  })
})

describe('summarize', () => {
  it('counts delivered orders as sales, cost and profit', () => {
    const t = summarize([order()], products)
    expect(t).toMatchObject({ sales: 300, cost: 200, grossProfit: 100, netProfit: 100, pipeline: 0, loss: 0, returnedCost: 0 })
    expect(t).toMatchObject({ count: 1, delivered: 1, pending: 0, returned: 0 })
  })

  it('holds booked figures steady when catalogue prices change later', () => {
    const booked = [order({ unitPrice: 150, unitCost: 100 })]
    const repriced = products.map((p) => ({ ...p, costPrice: p.costPrice * 3, sellingPrice: p.sellingPrice * 3 }))
    expect(summarize(booked, repriced)).toMatchObject({ sales: 300, cost: 200, grossProfit: 100 })
  })

  it('keeps pending revenue out of sales and puts it in the pipeline', () => {
    const t = summarize([order({ status: 'pending' })], products)
    expect(t.sales).toBe(0)
    expect(t.pipeline).toBe(300)
    expect(t.netProfit).toBe(0) // not realized yet
  })

  it('writes off returned orders as loss at cost', () => {
    const t = summarize([order({ status: 'returned' })], products)
    expect(t.sales).toBe(0)
    expect(t.returnedCost).toBe(200)
    expect(t.loss).toBe(200)
    expect(t.netProfit).toBe(-200)
  })

  it('adds negative margins to loss without double counting returns', () => {
    const t = summarize([order({ productId: 'p2', quantity: 1 })], products)
    expect(t.sales).toBe(80)
    expect(t.grossProfit).toBe(-20)
    expect(t.loss).toBe(20)
    expect(t.netProfit).toBe(-20)
  })

  it('mixes statuses into one consistent picture', () => {
    const t = summarize(
      [
        order({ productId: 'p1', quantity: 2 }), // sales 300, profit 100
        order({ productId: 'p3', quantity: 1, status: 'pending' }), // pipeline 90
        order({ productId: 'p3', quantity: 1, status: 'returned' }), // cost 50 -> loss
      ],
      products
    )
    expect(t.sales).toBe(300)
    expect(t.pipeline).toBe(90)
    expect(t.loss).toBe(50)
    expect(t.netProfit).toBe(50)
    expect(t.count).toBe(3)
  })

  it('ignores orders whose product was deleted', () => {
    const t = summarize([order({ productId: 'zz' })], products)
    expect(t.count).toBe(1)
    expect(t.sales).toBe(0)
    expect(t.delivered).toBe(0)
  })
})

describe('getSalesTrend', () => {
  it('returns one row per day, oldest first, ending today', () => {
    const rows = getSalesTrend([], products, 7)
    expect(rows).toHaveLength(7)
    expect(rows[0].date).toBe(format(subDays(startOfDay(new Date()), 6), 'yyyy-MM-dd'))
    expect(rows[6].date).toBe(format(startOfDay(new Date()), 'yyyy-MM-dd'))
    expect(rows.every((r) => r.sales === 0)).toBe(true)
  })

  it('buckets delivered orders by day', () => {
    const rows = getSalesTrend([order({ quantity: 2, date: daysAgo(0) })], products, 7)
    expect(rows[6]).toMatchObject({ sales: 300, cost: 200, profit: 100 })
  })

  it('carries pipeline, loss and count per day for the KPI sparklines', () => {
    const rows = getSalesTrend(
      [
        order({ status: 'pending', date: daysAgo(0) }), // pipeline 300
        order({ status: 'returned', quantity: 1, date: daysAgo(0) }), // writes off 100 of cost
        order({ productId: 'p2', quantity: 3, date: daysAgo(0) }), // delivered 240 at a 60 loss
        order({ date: daysAgo(1) }),
      ],
      products,
      7
    )
    expect(rows[6]).toMatchObject({ count: 3, pipeline: 300, sales: 240, profit: -160, loss: 160 })
    expect(rows[5]).toMatchObject({ count: 1, sales: 300, loss: 0 })
  })

  it('skips pending orders and charges returns against profit', () => {
    const rows = getSalesTrend(
      [order({ status: 'pending', date: daysAgo(0) }), order({ status: 'returned', quantity: 1, date: daysAgo(0) })],
      products,
      7
    )
    expect(rows[6].sales).toBe(0)
    expect(rows[6].cost).toBe(100)
    expect(rows[6].profit).toBe(-100)
  })

  it('drops orders outside the window', () => {
    const rows = getSalesTrend([order({ date: daysAgo(30) })], products, 7)
    expect(rows.reduce((s, r) => s + r.sales, 0)).toBe(0)
  })

  it('buckets against an explicit anchor when a ticking dashboard supplies one', () => {
    const noon = new Date(2026, 10, 5, 12, 0, 0)
    const rows = getSalesTrend([order({ date: noon.toISOString() })], products, 7, noon)
    expect(rows).toHaveLength(7)
    expect(rows[6].date).toBe('2026-11-05')
    expect(rows[0].date).toBe('2026-10-30')
    expect(rows[6].sales).toBe(300)
  })
})

describe('product and vendor grouping', () => {
  const orders = [
    order({ productId: 'p1', quantity: 4 }), // sales 600, profit 200
    order({ productId: 'p3', quantity: 5 }), // sales 450, profit 200
    order({ productId: 'p3', quantity: 2, status: 'pending' }),
    order({ productId: 'p3', quantity: 1, status: 'returned' }),
    order({ productId: 'p2', quantity: 3, vendorId: 'v2' }), // sales 240, profit -60
  ]

  it('ranks products by delivered revenue', () => {
    const top = getTopProducts(orders, products, 5)
    expect(top.map((t) => t.name)).toEqual(['Alpha', 'Gamma', 'Beta'])
    expect(top[0].revenue).toBe(600)
  })

  it('honours the limit', () => {
    expect(getTopProducts(orders, products, 2)).toHaveLength(2)
  })

  it('never lets pending or returned orders into product revenue', () => {
    const gamma = getTopProducts(orders, products, 5).find((t) => t.name === 'Gamma')
    expect(gamma.revenue).toBe(450)
    expect(gamma.profit).toBe(200)
  })

  it('sorts the profit chart by profit', () => {
    const rows = getProfitByProduct(orders, products)
    expect(rows.map((r) => r.profit)).toEqual([200, 200, -60])
  })

  it('groups delivered revenue by vendor and sorts descending', () => {
    const rows = getSalesByVendor(orders, products, vendors)
    expect(rows).toEqual([
      { name: 'Vendor One', value: 1050 },
      { name: 'Vendor Two', value: 240 },
    ])
  })

  it('skips vendors that no longer exist', () => {
    expect(getSalesByVendor([order({ vendorId: 'ghost' })], products, vendors)).toEqual([])
  })
})

describe('product analytics', () => {
  // Alpha: 4 delivered units + 2 returned. Beta: 3 delivered at a loss. Gamma: 5 delivered.
  const orders = [
    order({ productId: 'p1', quantity: 4 }), // sales 600, profit 200
    order({ productId: 'p1', quantity: 2, status: 'returned' }),
    order({ productId: 'p2', quantity: 3 }), // sales 240, profit -60
    order({ productId: 'p3', quantity: 5 }), // sales 450, profit 200
    order({ productId: 'p3', quantity: 2, status: 'pending' }), // ignored by the rollup
  ]

  it('rolls up per-product totals with margin, runway and return rate', () => {
    const [alpha, beta, gamma] = getProductAnalytics(orders, products, 10)
    expect(alpha).toMatchObject({ delivered: 1, deliveredUnits: 4, returned: 1, sales: 600, grossProfit: 200, marginPct: 33.33, returnRate: 50, daysToStockout: 25 })
    expect(beta).toMatchObject({ marginPct: -25, returnRate: 0, daysToStockout: 33.33 })
    expect(gamma).toMatchObject({ marginPct: 44.44, returnRate: 0, daysToStockout: 20 })
  })

  it('leaves the runway null when a product has not shipped in the window', () => {
    const rows = getProductAnalytics([], products, 30)
    expect(rows.every((r) => r.daysToStockout === null && r.marginPct === 0)).toBe(true)
  })

  it('ranks products by return rate and drops those with no fulfilled orders', () => {
    expect(getReturnRateByProduct(orders, products, 10)).toEqual([
      { name: 'Alpha', returnRate: 50, returned: 1, delivered: 1 },
      { name: 'Beta', returnRate: 0, returned: 0, delivered: 1 },
      { name: 'Gamma', returnRate: 0, returned: 0, delivered: 1 },
    ])
  })

  it('returns nothing when no order was fulfilled', () => {
    expect(getReturnRateByProduct([order({ status: 'pending' })], products, 10)).toEqual([])
  })

  it('orders the Pareto ladder by revenue with running shares and ABC classes', () => {
    const rows = getPareto(orders, products, 10)
    expect(rows.map((r) => r.name)).toEqual(['Alpha', 'Gamma', 'Beta'])
    expect(rows.map((r) => r.abc)).toEqual(['A', 'B', 'C'])
    expect(rows[0].share).toBe(46.51)
    expect(rows[1].cumulativePct).toBe(81.4)
    expect(rows[2].cumulativePct).toBe(100)
  })

  it('keeps the Pareto empty when nothing sold', () => {
    expect(getPareto([order({ status: 'pending' })], products, 10)).toEqual([])
  })
})

describe('getOrderStatus', () => {
  it('reports the three statuses as fixed slices', () => {
    const rows = getOrderStatus([order(), order({ status: 'pending' }), order({ status: 'returned' })])
    expect(rows).toEqual([
      { name: 'Delivered', value: 1 },
      { name: 'Pending', value: 1 },
      { name: 'Returned', value: 1 },
    ])
  })
})

describe('rangeWindow', () => {
  it('spans whole days and ends at the close of today', () => {
    const w = rangeWindow(30)
    const now = new Date()
    expect(w.start.getTime()).toBe(startOfDay(subDays(now, 29)).getTime())
    expect(w.end.getTime()).toBe(endOfDay(now).getTime())
    expect(w.prevStart.getTime()).toBe(startOfDay(subDays(now, 59)).getTime())
    expect(parseISO(format(w.start, 'yyyy-MM-dd')).getTime()).toBe(w.start.getTime())
  })

  it('labels the window for the UI', () => {
    const label = rangeWindow(7).label
    expect(label).toMatch(/^\d{2} \w{3} \d{4} - \d{2} \w{3} \d{4}$/)
  })

  it('anchors on the clock it is given, so a tick can move the window', () => {
    const noon = new Date(2026, 10, 5, 12, 0, 0)
    const w = rangeWindow(7, noon)
    expect(w.start.getTime()).toBe(startOfDay(subDays(noon, 6)).getTime())
    expect(w.prevStart.getTime()).toBe(startOfDay(subDays(noon, 13)).getTime())
    expect(w.end.getTime()).toBe(endOfDay(noon).getTime())
    expect(w.label).toBe('30 Oct 2026 - 05 Nov 2026')
  })
})
