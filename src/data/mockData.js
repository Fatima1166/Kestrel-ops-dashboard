import { addHours, startOfDay, subDays } from 'date-fns'

// Demo catalogue. p6 sells below cost on purpose so the loss/negative-margin
// metrics have real data to show, and p7/p8 exercise the low-stock states.
export const products = [
  { id: 'p1', name: 'Wireless Earbuds Pro', costPrice: 3200, sellingPrice: 4500, stock: 48 },
  { id: 'p2', name: 'Mechanical Keyboard', costPrice: 5800, sellingPrice: 8200, stock: 22 },
  { id: 'p3', name: 'USB-C Hub 7-in-1', costPrice: 2100, sellingPrice: 2900, stock: 65 },
  { id: 'p4', name: 'Aluminum Laptop Stand', costPrice: 1500, sellingPrice: 2400, stock: 31 },
  { id: 'p5', name: 'Portable SSD 1TB', costPrice: 14500, sellingPrice: 17800, stock: 14 },
  { id: 'p6', name: 'Webcam HD 1080p', costPrice: 3900, sellingPrice: 3600, stock: 9 },
  { id: 'p7', name: 'Noise-Cancelling Headset', costPrice: 9200, sellingPrice: 12900, stock: 6 },
  { id: 'p8', name: '4K Monitor 27"', costPrice: 28000, sellingPrice: 34500, stock: 0 },
]

export const vendors = [
  { id: 'v1', name: 'TechSource Traders', contact: '0300-1234567', suppliedProductIds: ['p1', 'p2', 'p3'] },
  { id: 'v2', name: 'Metro Electronics', contact: '0321-7654321', suppliedProductIds: ['p3', 'p4', 'p5'] },
  { id: 'v3', name: 'Capital Gadgets', contact: '0333-9081726', suppliedProductIds: ['p1', 'p5', 'p6', 'p7'] },
  { id: 'v4', name: 'Punjab Accessories', contact: '0345-5567788', suppliedProductIds: ['p2', 'p4', 'p6'] },
  { id: 'v5', name: 'Skyline Distributors', contact: '0301-4477889', suppliedProductIds: ['p5', 'p7', 'p8'] },
]

const SEED_DAYS = 200

// Fixed PRNG so the demo data is identical on every reload (diffable charts, stable screenshots).
function mulberry32(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rand = mulberry32(0xa11ce)

// Repeated ids act as weights: some SKUs move in volume, others are rare.
const POPULAR = ['p1', 'p1', 'p1', 'p3', 'p3', 'p3', 'p2', 'p2', 'p4', 'p4', 'p5', 'p6', 'p7', 'p8']
const suppliersOf = {}
for (const p of products) suppliersOf[p.id] = vendors.filter((v) => v.suppliedProductIds.includes(p.id))

function statusFor(daysAgo) {
  const roll = rand()
  // Old orders are settled; recent ones are still mostly in flight.
  const pendingChance = daysAgo <= 7 ? 0.34 : daysAgo <= 21 ? 0.12 : 0.03
  const returnedChance = daysAgo <= 2 ? 0.01 : 0.07
  if (roll < returnedChance) return 'returned'
  if (roll < returnedChance + pendingChance) return 'pending'
  return 'delivered'
}

function buildOrders() {
  const today = startOfDay(new Date())
  const rows = []
  for (let d = SEED_DAYS - 1; d >= 0; d--) {
    const day = subDays(today, d)
    const weekend = [0, 6].includes(day.getDay())
    // Business grows slowly across the window so trends have a shape.
    const volume = (1 + rand() * 2) * (1 + (SEED_DAYS - d) / SEED_DAYS) * (weekend ? 0.6 : 1)
    const count = Math.max(1, Math.round(volume))
    for (let i = 0; i < count; i++) {
      const productId = POPULAR[Math.floor(rand() * POPULAR.length)]
      const suppliers = suppliersOf[productId]
      const vendor = suppliers[Math.floor(rand() * suppliers.length)]
      rows.push({
        productId,
        vendorId: vendor.id,
        quantity: 1 + Math.floor(Math.pow(rand(), 1.6) * 8),
        date: addHours(day, 9 + Math.floor(rand() * 9)).toISOString(),
        status: statusFor(d),
      })
    }
  }
  rows.sort((a, b) => a.date.localeCompare(b.date))
  return rows.map((r, i) => ({ id: `ORD-${1001 + i}`, ...r }))
}

// `stock` above already reflects the seeded history. Only orders created, edited
// or deleted at runtime move inventory (see utils/inventory.js + DataContext).
export const seed = { products, vendors, orders: buildOrders() }
