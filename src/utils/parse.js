// Import parsing, kept pure and dependency-free so it is unit-testable and never
// touches React. A CSV/PDF is reduced to a table ({ headers, rows }), then columns
// are mapped onto entity fields and each row is coerced + validated into a payload
// that the DataContext reducer can add with a generated id.

// ---- table extraction -------------------------------------------------------

// RFC4180-ish: honours quoted fields, embedded delimiters/newlines and "" escapes.
export function parseDelimited(text, delim) {
  const rows = []
  let row = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ } else inQuotes = false
      } else field += c
      continue
    }
    if (c === '"') inQuotes = true
    else if (c === delim) { row.push(field); field = '' }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
    else if (c !== '\r') field += c
  }
  if (field.length || row.length) { row.push(field); rows.push(row) }
  return rows
}

const DELIMS = [',', '\t', ';', '|']
// Pick whichever candidate delimiter appears most in the header line.
export function detectDelimiter(headerLine) {
  let best = ','
  let bestCount = 0
  for (const d of DELIMS) {
    const n = headerLine.split(d).length - 1
    if (n > bestCount) { bestCount = n; best = d }
  }
  return best
}

export function parseTable(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '')
  const firstLine = clean.split(/\r?\n/, 1)[0]
  const matrix = parseDelimited(clean, detectDelimiter(firstLine)).filter((r) => r.some((c) => String(c).trim() !== ''))
  if (!matrix.length) return { headers: [], rows: [] }
  return { headers: matrix[0].map((h) => String(h).trim()), rows: matrix.slice(1) }
}

// ---- entity field definitions ----------------------------------------------

// aliases are matched after normalization, so "Cost Price (Rs)", "cost_price"
// and "costPrice" all resolve to the same field.
export const ENTITIES = {
  product: {
    label: 'Products',
    fields: [
      { name: 'name', label: 'Name', required: true, aliases: ['name', 'product', 'productname', 'item', 'title', 'sku'] },
      { name: 'costPrice', label: 'Cost Price', required: true, numeric: 'money', aliases: ['cost', 'costprice', 'costprs', 'buyprice', 'purchaseprice', 'cogs'] },
      { name: 'sellingPrice', label: 'Selling Price', required: true, numeric: 'money', aliases: ['sell', 'sellingprice', 'price', 'saleprice', 'mrp', 'listprice'] },
      { name: 'stock', label: 'Stock', required: true, numeric: 'int', aliases: ['stock', 'qty', 'quantity', 'onhand', 'inventory', 'units'] },
    ],
  },
  vendor: {
    label: 'Vendors',
    fields: [
      { name: 'name', label: 'Name', required: true, aliases: ['name', 'vendor', 'supplier', 'vendorname', 'company'] },
      { name: 'contact', label: 'Contact', required: true, aliases: ['contact', 'phone', 'mobile', 'tel', 'email', 'contactno', 'phonenumber'] },
      { name: 'products', label: 'Products Supplied (optional)', list: true, aliases: ['products', 'suppliedproducts', 'productids', 'items', 'catalogue'] },
    ],
  },
  order: {
    label: 'Orders',
    fields: [
      { name: 'product', label: 'Product (name or ID)', required: true, ref: 'product', aliases: ['product', 'productname', 'productid', 'item', 'sku'] },
      { name: 'vendor', label: 'Vendor (name or ID)', required: true, ref: 'vendor', aliases: ['vendor', 'vendorname', 'vendorid', 'supplier'] },
      { name: 'quantity', label: 'Quantity', required: true, numeric: 'qty', aliases: ['quantity', 'qty', 'units', 'count'] },
      { name: 'date', label: 'Date', required: true, date: true, aliases: ['date', 'orderdate', 'created', 'createdat', 'time'] },
      { name: 'status', label: 'Status', required: true, status: true, aliases: ['status', 'state', 'orderstatus'] },
    ],
  },
}

const STATUSES = ['pending', 'delivered', 'returned']

// ---- header matching --------------------------------------------------------

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')

export function autoMap(headers, entity) {
  const def = ENTITIES[entity]
  const nh = headers.map(norm)
  const map = {}
  for (const f of def.fields) {
    const na = f.aliases.map(norm)
    // exact normalised match first, then a startsWith fallback (cost → "cost price")
    let idx = nh.findIndex((h) => na.includes(h))
    if (idx === -1) idx = nh.findIndex((h) => na.some((a) => h.startsWith(a) || a.startsWith(h)))
    map[f.name] = idx
  }
  return map
}

// ---- cell coercion ----------------------------------------------------------

const cell = (row, idx) => (idx === -1 || idx === undefined ? '' : String(row[idx] ?? '').trim())

// money strips thousands separators and currency symbols: "Rs 12,500" → 12500
function toNumber(raw) {
  const cleaned = raw.replace(/[, ]/g, '').replace(/[^\d.-]/g, '')
  if (cleaned === '' || cleaned === '-' || cleaned === '.') return NaN
  return Number(cleaned)
}

function toInt(raw) {
  const n = toNumber(raw)
  return Number.isNaN(n) ? NaN : Math.trunc(n)
}

function toIsoDate(raw) {
  const s = raw.trim()
  if (!s) return null
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return new Date(`${s.slice(0, 10)}T10:00:00`).toISOString()
  const d = new Date(s)
  return Number.isNaN(d.getTime()) ? null : new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10, 0, 0).toISOString()
}

function resolveRef(list, value) {
  const v = value.toLowerCase()
  const hit = list.find((x) => String(x.id).toLowerCase() === v) || list.find((x) => norm(x.name) === norm(value))
  return hit ? hit.id : null
}

// ---- row builders -----------------------------------------------------------

function buildProduct(row, map) {
  const name = cell(row, map.name)
  if (!name) throw new Error('missing product name')
  const costPrice = toNumber(cell(row, map.costPrice))
  const sellingPrice = toNumber(cell(row, map.sellingPrice))
  const stock = toInt(cell(row, map.stock))
  if (Number.isNaN(costPrice) || costPrice < 0) throw new Error(`invalid cost price "${cell(row, map.costPrice)}"`)
  if (Number.isNaN(sellingPrice) || sellingPrice < 0) throw new Error(`invalid selling price "${cell(row, map.sellingPrice)}"`)
  if (Number.isNaN(stock) || stock < 0) throw new Error(`invalid stock "${cell(row, map.stock)}"`)
  return { name, costPrice, sellingPrice, stock }
}

function buildVendor(row, map, ctx) {
  const name = cell(row, map.name)
  if (!name) throw new Error('missing vendor name')
  const contact = cell(row, map.contact)
  if (!contact) throw new Error('missing contact')
  const supplied = cell(row, map.products)
    ? cell(row, map.products).split(/[;|,\n]/).map((n) => resolveRef(ctx.products, n)).filter(Boolean)
    : []
  return { name, contact, suppliedProductIds: [...new Set(supplied)] }
}

function buildOrder(row, map, ctx) {
  const productId = resolveRef(ctx.products, cell(row, map.product))
  if (!productId) throw new Error(`product "${cell(row, map.product)}" not found — import products first`)
  const vendorId = resolveRef(ctx.vendors, cell(row, map.vendor))
  if (!vendorId) throw new Error(`vendor "${cell(row, map.vendor)}" not found — import vendors first`)
  const quantity = toInt(cell(row, map.quantity))
  if (Number.isNaN(quantity) || quantity < 1) throw new Error(`invalid quantity "${cell(row, map.quantity)}"`)
  const date = toIsoDate(cell(row, map.date))
  if (!date) throw new Error(`invalid date "${cell(row, map.date)}"`)
  const status = cell(row, map.status).toLowerCase() || 'pending'
  if (!STATUSES.includes(status)) throw new Error(`unknown status "${cell(row, map.status)}"`)
  return { productId, vendorId, quantity, date, status }
}

const BUILDERS = { product: buildProduct, vendor: buildVendor, order: buildOrder }

// Coerce every row against the chosen mapping. Returns the payloads that passed
// and the reasons the rest failed, so the UI can preview before committing.
export function buildImport({ entity, rows, map, products = [], vendors = [] }) {
  const ctx = { products, vendors }
  const items = []
  const errors = []
  const missing = ENTITIES[entity].fields.filter((f) => f.required && map[f.name] === -1).map((f) => f.label)
  if (missing.length) return { items: [], errors: [{ line: 0, reason: `No column mapped to: ${missing.join(', ')}` }] }
  rows.forEach((row, i) => {
    const line = i + 2 // header is line 1
    try {
      items.push(BUILDERS[entity](row, map, ctx))
    } catch (e) {
      errors.push({ line, reason: e.message })
    }
  })
  return { items, errors }
}

// ---- templates --------------------------------------------------------------

export const REQUIRED_HINT = (entity) =>
  ENTITIES[entity].fields.filter((f) => f.required).map((f) => f.label).join(', ')

export function entityTemplate(entity) {
  const samples = {
    product: [
      ['Wireless Earbuds', '3200', '4500', '48'],
      ['USB-C Hub', '2100', '2900', '65'],
    ],
    vendor: [
      ['TechSource Traders', '0300-1234567', 'Wireless Earbuds; USB-C Hub'],
      ['Metro Electronics', '0321-7654321', ''],
    ],
    order: [
      ['Wireless Earbuds', 'TechSource Traders', '2', '2026-11-01', 'delivered'],
      ['USB-C Hub', 'Metro Electronics', '1', '2026-11-03', 'pending'],
    ],
  }
  const def = ENTITIES[entity]
  const head = def.fields.map((f) => f.label).join(',')
  const body = samples[entity].map((r) => r.join(',')).join('\n')
  return `${head}\n${body}`
}
