import { describe, expect, it } from 'vitest'
import { applyStockChanges, availableStock, stockChangesFor, stockDelta } from './inventory.js'

const product = (over = {}) => ({ id: 'p1', name: 'Alpha', stock: 48, ...over })
const order = (over = {}) => ({ productId: 'p1', quantity: 4, status: 'delivered', ...over })

describe('stockDelta', () => {
  it('removes units when an order is delivered', () => {
    expect(stockDelta(order({ status: 'delivered', quantity: 4 }))).toBe(-4)
  })

  it('puts units back when an order is returned', () => {
    expect(stockDelta(order({ status: 'returned', quantity: 4 }))).toBe(4)
  })

  it('leaves stock alone while an order is pending', () => {
    expect(stockDelta(order({ status: 'pending', quantity: 4 }))).toBe(0)
  })
})

describe('applyStockChanges', () => {
  it('returns the same array when nothing changed', () => {
    const products = [product()]
    expect(applyStockChanges(products, [])).toBe(products)
  })

  it('applies deltas and reverses them with sign -1', () => {
    const products = [product()]
    const after = applyStockChanges(products, stockChangesFor([order()]))
    expect(after[0].stock).toBe(44)
    const undone = applyStockChanges(after, stockChangesFor([order()], -1))
    expect(undone[0].stock).toBe(48)
  })

  it('sums several orders of the same product in one pass', () => {
    const changes = stockChangesFor([order({ quantity: 3 }), order({ quantity: 5, status: 'pending' }), order({ quantity: 2, status: 'returned' })])
    expect(applyStockChanges([product()], changes)[0].stock).toBe(47)
  })

  it('never lets stock go negative', () => {
    expect(applyStockChanges([product({ stock: 2 })], stockChangesFor([order({ quantity: 9 })]))[0].stock).toBe(0)
  })

  it('leaves untouched products as the identical object', () => {
    const other = product({ id: 'p2' })
    const out = applyStockChanges([product(), other], stockChangesFor([order()]))
    expect(out[1]).toBe(other)
  })
})

describe('availableStock', () => {
  it('is plain stock for a brand new order', () => {
    expect(availableStock(product({ stock: 44 }), undefined)).toBe(44)
  })

  it('gives back what the order being edited already took', () => {
    expect(availableStock(product({ stock: 44 }), order({ status: 'delivered', quantity: 4 }))).toBe(48)
  })

  it('takes back what a returned order added', () => {
    expect(availableStock(product({ stock: 52 }), order({ status: 'returned', quantity: 4 }))).toBe(48)
  })

  it('ignores an order for a different product', () => {
    expect(availableStock(product({ stock: 44 }), order({ productId: 'p9', quantity: 4 }))).toBe(44)
  })
})
