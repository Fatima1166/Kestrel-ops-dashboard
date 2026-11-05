// Inventory rules, kept in one place so the reducer and the forms agree.
//   delivered -> units leave the warehouse
//   returned  -> units come back
//   pending   -> not shipped yet, so stock is untouched
export function stockDelta(order) {
  if (order.status === 'delivered') return -order.quantity
  if (order.status === 'returned') return order.quantity
  return 0
}

// changes: [{ productId, delta }] -> new products array (never negative)
export function applyStockChanges(products, changes) {
  if (!changes.length) return products
  const map = {}
  for (const c of changes) map[c.productId] = (map[c.productId] ?? 0) + c.delta
  return products.map((p) => (map[p.id] ? { ...p, stock: Math.max(0, p.stock + map[p.id]) } : p))
}

export const stockChangesFor = (orders, sign = 1) =>
  orders.map((o) => ({ productId: o.productId, delta: stockDelta(o) * sign }))

// Units a new order can claim: current stock plus whatever this very order
// already took out of (or put back into) stock while it existed.
export function availableStock(product, existingOrder) {
  const reserved = existingOrder && existingOrder.productId === product.id ? -stockDelta(existingOrder) : 0
  return product.stock + reserved
}
