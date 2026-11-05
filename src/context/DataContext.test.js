import { describe, expect, it } from 'vitest'
import { buildCombined } from '../utils/parse.js'
import { calc, summarize } from '../utils/chartData.js'
import { reducer } from './DataContext.jsx'

const empty = { products: [], vendors: [], orders: [] }

const twoProducts = {
  products: [
    { id: 'p1', name: 'Widget', costPrice: 100, sellingPrice: 150, stock: 10 },
    { id: 'p2', name: 'Gizmo', costPrice: 200, sellingPrice: 400, stock: 10 },
  ],
  vendors: [{ id: 'v1', name: 'Acme', suppliedProductIds: [] }],
  orders: [],
}
const newOrder = (over = {}) => ({
  type: 'ADD', entity: 'order',
  payload: { productId: 'p1', vendorId: 'v1', quantity: 1, status: 'pending', date: '2026-11-01T05:00:00.000Z', ...over },
})

const file = [
  'Products',
  'Name,Cost,Selling,Stock',
  'Widget,4800,5500,10',
  'Gizmo,500,900,4',
  '',
  'Vendors',
  'Name,Contact,Products Supplied',
  'Acme,0300-1112223,Widget; Gizmo',
  'Beta,0300-9998887,',
  '',
  'Orders',
  'Product,Vendor,Quantity,Date,Status',
  'Widget,Acme,2,2026-11-01,delivered',
  'Gizmo,Beta,1,2026-11-02,returned',
  'Widget,Acme,5,2026-11-03,pending',
].join('\n')

describe('IMPORT_ALL', () => {
  const state = reducer(empty, { type: 'IMPORT_ALL', payload: buildCombined({ text: file }) })

  it('creates every entity from one action', () => {
    expect([state.products.length, state.vendors.length, state.orders.length]).toEqual([2, 2, 3])
  })

  it('links names to the ids minted in the same action', () => {
    const widget = state.products.find((p) => p.name === 'Widget')
    const acme = state.vendors.find((v) => v.name === 'Acme')
    expect(state.orders.every((o) => state.products.some((p) => p.id === o.productId))).toBe(true)
    expect(state.orders.filter((o) => o.productId === widget.id && o.vendorId === acme.id)).toHaveLength(2)
    expect(acme.suppliedProductIds).toEqual([widget.id, state.products.find((p) => p.name === 'Gizmo').id])
  })

  it('leaves a vendor with no catalogue empty rather than half-resolved', () => {
    expect(state.vendors.find((v) => v.name === 'Beta').suppliedProductIds).toEqual([])
  })

  it('moves stock only for delivered and returned orders', () => {
    const widget = state.products.find((p) => p.name === 'Widget')
    const gizmo = state.products.find((p) => p.name === 'Gizmo')
    expect(widget.stock).toBe(8) // 10 - 2 delivered, the pending order touches nothing
    expect(gizmo.stock).toBe(5) // 4 + 1 returned
  })

  it('reuses the catalogue on a second run and only adds the new orders', () => {
    const widgetId = state.products.find((p) => p.name === 'Widget').id
    const next = reducer(state, {
      type: 'IMPORT_ALL',
      payload: buildCombined({ text: file, products: state.products, vendors: state.vendors }),
    })
    expect(next.products.map((p) => p.id)).toEqual(state.products.map((p) => p.id))
    expect(next.vendors.map((v) => v.id)).toEqual(state.vendors.map((v) => v.id))
    // the catalogue is not re-added, so only the three orders move stock again
    expect(next.orders.length).toBe(state.orders.length + 3)
    expect(next.products.find((p) => p.id === widgetId).stock).toBe(6) // 8 - 2 delivered
    expect(new Set(next.orders.map((o) => o.id)).size).toBe(next.orders.length)
  })

  it('drops an order whose product or vendor cannot be matched', () => {
    const state2 = reducer(empty, {
      type: 'IMPORT_ALL',
      payload: { products: [], vendors: [], orders: [{ productName: 'Ghost', vendorName: 'Acme', quantity: 1, date: '2026-11-01T05:00:00.000Z', status: 'pending' }] },
    })
    expect(state2.orders).toHaveLength(0)
  })

  it('stamps the catalogue prices onto every order it creates', () => {
    const widget = state.products.find((p) => p.name === 'Widget')
    const gizmo = state.products.find((p) => p.name === 'Gizmo')
    expect(state.orders.filter((o) => o.productId === widget.id).every((o) => o.unitPrice === 5500 && o.unitCost === 4800)).toBe(true)
    expect(state.orders.filter((o) => o.productId === gizmo.id).every((o) => o.unitPrice === 900 && o.unitCost === 500)).toBe(true)
  })
})

describe('order price snapshot', () => {
  it('records the prices of the moment an order is booked', () => {
    const state = reducer(twoProducts, newOrder())
    expect(state.orders[0]).toMatchObject({ productId: 'p1', unitPrice: 150, unitCost: 100 })
  })

  it('does not rewrite the order when the product is repriced afterwards', () => {
    const booked = reducer(twoProducts, newOrder({ quantity: 2, status: 'delivered' }))
    const repriced = reducer(booked, { type: 'EDIT', entity: 'product', payload: { ...booked.products[0], sellingPrice: 900, costPrice: 700 } })
    const order = repriced.orders[0]
    expect(calc(order, repriced.products.find((p) => p.id === order.productId))).toEqual({ sales: 300, cost: 200, profit: 100 })
    expect(summarize(repriced.orders, repriced.products)).toMatchObject({ sales: 300, cost: 200, grossProfit: 100 })
  })

  it('keeps the recorded prices through an edit that only moves the status', () => {
    const booked = reducer(twoProducts, newOrder())
    const shipped = reducer(booked, { type: 'EDIT', entity: 'order', payload: { id: booked.orders[0].id, status: 'delivered' } })
    expect(shipped.orders[0]).toMatchObject({ status: 'delivered', unitPrice: 150, unitCost: 100 })
  })

  it('re-stamps when the order is moved to a different product', () => {
    const booked = reducer(twoProducts, newOrder())
    const moved = reducer(booked, { type: 'EDIT', entity: 'order', payload: { id: booked.orders[0].id, productId: 'p2' } })
    expect(moved.orders[0]).toMatchObject({ productId: 'p2', unitPrice: 400, unitCost: 200 })
  })

  it('stamps an order import the same way as a single add', () => {
    const state = reducer(twoProducts, { type: 'IMPORT', entity: 'order', payload: [{ productId: 'p2', vendorId: 'v1', quantity: 3, status: 'delivered', date: '2026-11-01T05:00:00.000Z' }] })
    expect(state.orders[0]).toMatchObject({ id: 'ORD-1001', unitPrice: 400, unitCost: 200 })
  })

  it('leaves no unpriceable order behind when a product is deleted', () => {
    const booked = reducer(twoProducts, newOrder())
    const orphaned = reducer(booked, { type: 'DELETE', entity: 'product', id: 'p1' })
    expect(orphaned.orders).toHaveLength(0) // deleting a product takes its orders with it
  })
})
