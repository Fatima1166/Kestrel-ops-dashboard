// Import parsing, kept pure and dependency-free so it is unit-testable and never
// touches React. A CSV/PDF is reduced to a table ({ headers, rows }), then columns
// are mapped onto entity fields and each row is coerced + validated into a payload
// that the DataContext reducer can add with a generated id.

// ---- table extraction -------------------------------------------------------

// RFC4180-ish: honours quoted fields, embedded delimiters/newlines and "" escapes.
// A quote only opens a quoted field at the start of one — a stray `"` inside plain
// text (`Laptop Sleeve 15"`) stays a character instead of swallowing the newline
// and merging the rows below it.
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
    if (c === '"') {
      if (field === '') inQuotes = true
      else field += c
    } else if (c === delim) { row.push(field); field = '' }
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

// Exported so the reducer can resolve names the same way the import does.
export const normalizeName = norm

export function autoMap(headers, entity) {
  const def = ENTITIES[entity]
  const nh = headers.map(norm)
  const map = {}
  for (const f of def.fields) {
    const na = f.aliases.map(norm)
    // exact normalised match first, then a startsWith fallback (cost → "cost price")
    let idx = nh.findIndex((h) => na.includes(h))
    // an empty header would "start with" every alias, so blanks never match
    if (idx === -1) idx = nh.findIndex((h) => h && na.some((a) => h.startsWith(a) || a.startsWith(h)))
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

// Numeric dates are read day-first, which is the convention of the exports this
// app sees. `d/m/y` where both parts fit under 13 is genuinely ambiguous, so the
// caller is told which way it went rather than left to guess.
const NUMERIC_DATE = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/

// { iso, ambiguous } on a parse, { iso: null } when there is nothing usable.
export function parseDate(raw) {
  const s = String(raw ?? '').trim()
  if (!s) return { iso: null }
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return { iso: new Date(`${s.slice(0, 10)}T10:00:00`).toISOString() }

  const m = s.match(NUMERIC_DATE)
  if (m) {
    const first = Number(m[1])
    const second = Number(m[2])
    const year = m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])
    // A part above 12 settles the order; otherwise it is day-first, flagged.
    const monthFirst = second > 12
    const day = monthFirst ? second : first
    const month = monthFirst ? first : second
    if (month < 1 || month > 12 || day < 1 || day > 31) return { iso: null }
    const d = new Date(year, month - 1, day, 10, 0, 0)
    // rejects impossible days that Date would silently roll into the next month
    if (d.getMonth() !== month - 1 || d.getDate() !== day) return { iso: null }
    return { iso: d.toISOString(), ambiguous: !monthFirst && first <= 12 }
  }

  const d = new Date(s)
  if (Number.isNaN(d.getTime())) return { iso: null }
  return { iso: new Date(d.getFullYear(), d.getMonth(), d.getDate(), 10, 0, 0).toISOString() }
}

// Calendar day in the machine's own timezone. Dates are stored as instants built
// at 10:00 local, so slicing the ISO string would report the wrong day anywhere
// east of Greenwich.
const localDay = (value) => {
  const d = new Date(value)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

// Delivered rows draw stock down and a future-dated order falls outside every
// window, so both are reported. They are warnings, not errors: importing a real
// order book is a legitimate thing to do, and silently dropping the row is worse
// than importing it and saying what looks odd.
function orderWarnings(item, product, now, stock = product?.stock) {
  if (!product) return []
  const out = []
  if (item.status === 'delivered' && item.quantity > stock) {
    out.push(`ships ${item.quantity} × ${product.name} but only ${stock} in stock — the level will floor at 0`)
  }
  // Compared by calendar day, never by instant: an order booked for today is not
  // in the future just because the import ran in the early hours.
  if (localDay(item.date) > localDay(now)) {
    out.push(`${product.name}: ${localDay(item.date)} is in the future`)
  }
  return out
}

function nextRunningStock(stock, item) {
  if (item.status === 'delivered') return Math.max(0, stock - item.quantity)
  if (item.status === 'returned') return stock + item.quantity
  return stock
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
  const { iso, ambiguous } = parseDate(cell(row, map.date))
  if (!iso) throw new Error(`invalid date "${cell(row, map.date)}"`)
  const status = cell(row, map.status).toLowerCase() || 'pending'
  if (!STATUSES.includes(status)) throw new Error(`unknown status "${cell(row, map.status)}"`)
  return { productId, vendorId, quantity, date: iso, status, ambiguousDate: ambiguous }
}

const BUILDERS = { product: buildProduct, vendor: buildVendor, order: buildOrder }

// Coerce every row against the chosen mapping. Returns the payloads that passed,
// the reasons the rest failed and the odd-but-importable rows, so the UI can
// preview all of it before committing.
export function buildImport({ entity, rows, map, products = [], vendors = [], now = Date.now() }) {
  const ctx = { products, vendors }
  const items = []
  const errors = []
  const warnings = []
  const missing = missingFields(entity, map)
  if (missing.length) return { items: [], errors: [{ line: 0, reason: `No column mapped to: ${missing.join(', ')}` }], warnings }
  const runningStock = new Map(products.map((p) => [p.id, p.stock]))
  rows.forEach((row, i) => {
    const line = i + 2 // header is line 1
    try {
      const item = BUILDERS[entity](row, map, ctx)
      if (entity === 'order') {
        const product = products.find((p) => p.id === item.productId)
        if (item.ambiguousDate) {
          warnings.push({ line, reason: `date "${cell(row, map.date)}" read as ${localDay(item.date)} (day first)` })
        }
        delete item.ambiguousDate
        const available = runningStock.get(item.productId) ?? product?.stock ?? 0
        orderWarnings(item, product, now, available).forEach((reason) => warnings.push({ line, reason }))
        if (product) runningStock.set(item.productId, nextRunningStock(available, item))
      }
      items.push(item)
    } catch (e) {
      errors.push({ line, reason: e.message })
    }
  })
  return { items, errors, warnings }
}

function missingFields(entity, map) {
  return ENTITIES[entity].fields.filter((f) => f.required && map[f.name] === -1).map((f) => f.label)
}

// ---- one file, all three entities ------------------------------------------

// Import order matters: orders point at products and vendors, vendors point at
// products, so a combined file is always replayed in this sequence.
const DEPS = { product: 0, vendor: 1, order: 2 }

// A lone cell naming a block, e.g. a "Products" caption above its header row.
const SECTION_TITLES = {
  product: ['products', 'product', 'items', 'item'],
  vendor: ['vendors', 'vendor', 'suppliers', 'supplier'],
  order: ['orders', 'order'],
}

const titleEntity = (text) => {
  const n = norm(text)
  return Object.keys(SECTION_TITLES).find((e) => SECTION_TITLES[e].includes(n)) ?? null
}

function firstDelimitedLine(text) {
  return text.split(/\r?\n/).find((l) => DELIMS.some((d) => l.includes(d))) ?? ''
}

// Text -> matrix, keeping the blank lines that separate sections.
export function toMatrix(text) {
  const clean = String(text ?? '').replace(/^\uFEFF/, '')
  return parseDelimited(clean, detectDelimiter(firstDelimitedLine(clean)))
}

// Split one matrix into tables. Boundaries are blank lines, a section title row,
// or a repeated header row — the last form is what a multi-table PDF export looks
// like, because positioned text carries no blank lines and page headers repeat.
export function splitSections(matrix) {
  const tables = []
  let block = []
  let hint = null
  let entity = null
  let start = 0
  let at = 0
  const flush = () => {
    const rows = block.filter((r) => r.some((c) => String(c).trim() !== ''))
    if (rows.length > 1) tables.push({ hint, start, headers: rows[0].map((h) => String(h).trim()), rows: rows.slice(1) })
    block = []
    hint = null
    entity = null
  }
  for (const row of matrix) {
    const cells = row.map((c) => String(c).trim()).filter((c) => c !== '')
    if (!cells.length) { flush(); at++; continue }
    if (cells.length === 1) {
      const titled = titleEntity(cells[0])
      if (titled) { flush(); hint = titled; start = at + 1; at++; continue }
    }
    // A second header row means the previous table ended, even with no gap. Only
    // a fully named row can be a header: a data row with a blank cell is not.
    const headerLike = cells.length === row.length ? detectEntity(row) : null
    if (block.length && headerLike && headerLike.entity !== entity) { flush(); start = at }
    if (!block.length) { entity = hint ?? headerLike?.entity ?? null; if (!hint) start = at }
    block.push(row)
    at++
  }
  flush()
  return tables
}

// Guess which entity a header row describes: all required columns must resolve.
export function detectEntity(headers) {
  let best = null
  for (const [entity, def] of Object.entries(ENTITIES)) {
    const map = autoMap(headers, entity)
    const required = def.fields.filter((f) => f.required)
    const hit = required.filter((f) => map[f.name] !== -1)
    if (hit.length !== required.length) continue
    const optional = def.fields.filter((f) => !f.required).filter((f) => map[f.name] !== -1).length
    if (!best || hit.length + optional > best.score) best = { entity, map, score: hit.length + optional }
  }
  return best
}

// Combined variants keep names instead of ids, because the rows that a name
// points at may only get their id later, inside the reducer.
function buildCombinedVendor(row, map) {
  const name = cell(row, map.name)
  if (!name) throw new Error('missing vendor name')
  const contact = cell(row, map.contact)
  if (!contact) throw new Error('missing contact')
  const supplied = cell(row, map.products) ? cell(row, map.products).split(/[;|\n]/).map((n) => n.trim()).filter(Boolean) : []
  return { name, contact, suppliedNames: supplied }
}

function buildCombinedOrder(row, map, ctx) {
  const productName = cell(row, map.product)
  const vendorName = cell(row, map.vendor)
  if (!productName) throw new Error('missing product name')
  if (!vendorName) throw new Error('missing vendor name')
  const quantity = toInt(cell(row, map.quantity))
  if (Number.isNaN(quantity) || quantity < 1) throw new Error(`invalid quantity "${cell(row, map.quantity)}"`)
  const { iso, ambiguous } = parseDate(cell(row, map.date))
  if (!iso) throw new Error(`invalid date "${cell(row, map.date)}"`)
  const status = cell(row, map.status).toLowerCase() || 'pending'
  if (!STATUSES.includes(status)) throw new Error(`unknown status "${cell(row, map.status)}"`)
  const product = ctx.productsByName.get(norm(productName))
  if (!product) throw new Error(`product "${productName}" is not in this file or the dashboard`)
  if (!ctx.vendorNames.has(norm(vendorName))) throw new Error(`vendor "${vendorName}" is not in this file or the dashboard`)
  return { productName, vendorName, quantity, date: iso, status, ambiguousDate: ambiguous }
}

// Turn one file into products + vendors + orders. Names already in the
// dashboard are reused rather than duplicated, since in a single all-in-one
// export the product block *is* the catalogue.
export function buildCombined({ text, matrix, products = [], vendors = [], now = Date.now() }) {
  const tables = splitSections(matrix ?? toMatrix(text ?? ''))
  const found = []
  const errors = []
  const warnings = []
  for (const t of tables) {
    const guess = (t.hint && ENTITIES[t.hint] ? { entity: t.hint, map: autoMap(t.headers, t.hint) } : null) ?? detectEntity(t.headers)
    if (!guess) {
      if (t.rows.some((r) => r.some((c) => String(c).trim() !== ''))) {
        errors.push({ line: 0, entity: t.hint ?? null, reason: `Unrecognised section "${ENTITIES[t.hint]?.label ?? t.headers.slice(0, 3).join(', ')}" — required columns: ${REQUIRED_HINT(t.hint ?? 'product')}` })
      }
      continue
    }
    const missing = missingFields(guess.entity, guess.map)
    if (missing.length) { errors.push({ line: 0, entity: guess.entity, reason: `${ENTITIES[guess.entity].label}: no column mapped to ${missing.join(', ')}` }); continue }
    found.push({ entity: guess.entity, map: guess.map, rows: t.rows, start: t.start })
  }
  found.sort((a, b) => DEPS[a.entity] - DEPS[b.entity])

  const out = { products: [], vendors: [], orders: [] }
  const skipped = { product: 0, vendor: 0, order: 0 }
  const existingProducts = new Set(products.map((p) => norm(p.name)))
  const existingVendors = new Set(vendors.map((v) => norm(v.name)))
  const fileProducts = new Set()
  const fileVendors = new Set()

  for (const section of found) {
    // New rows have no id yet, so orders find their product by name — the same
    // way the reducer will resolve it later.
    const byName = new Map()
    for (const p of [...products, ...out.products]) byName.set(norm(p.name), p)
    const runningStock = new Map([...byName.entries()].map(([k, p]) => [k, p.stock]))
    const ctx = {
      productsByName: byName,
      vendorNames: new Set([...existingVendors, ...fileVendors]),
    }
    const productOf = (name) => byName.get(norm(name))
    section.rows.forEach((row, i) => {
      const line = section.start + i + 2 // absolute position in the file
      try {
        if (section.entity === 'product') {
          const item = buildProduct(row, section.map)
          if (existingProducts.has(norm(item.name)) || fileProducts.has(norm(item.name))) { skipped.product++; return }
          fileProducts.add(norm(item.name))
          out.products.push(item)
        } else if (section.entity === 'vendor') {
          const item = buildCombinedVendor(row, section.map)
          if (existingVendors.has(norm(item.name)) || fileVendors.has(norm(item.name))) { skipped.vendor++; return }
          fileVendors.add(norm(item.name))
          out.vendors.push(item)
        } else {
          const item = buildCombinedOrder(row, section.map, ctx)
          const key = norm(item.productName)
          const product = productOf(item.productName)
          if (item.ambiguousDate) {
            warnings.push({ line, entity: 'order', reason: `date "${cell(row, section.map.date)}" read as ${localDay(item.date)} (day first)` })
          }
          delete item.ambiguousDate
          const available = runningStock.get(key) ?? product?.stock ?? 0
          orderWarnings(item, product, now, available).forEach((reason) => warnings.push({ line, entity: 'order', reason }))
          if (product) runningStock.set(key, nextRunningStock(available, item))
          out.orders.push(item)
        }
      } catch (e) {
        errors.push({ line, entity: section.entity, reason: `${ENTITIES[section.entity].label.slice(0, -1)}: ${e.message}` })
      }
    })
  }
  return { ...out, sections: found, errors, warnings, skipped }
}

// ---- templates --------------------------------------------------------------

export const REQUIRED_HINT = (entity) =>
  ENTITIES[entity].fields.filter((f) => f.required).map((f) => f.label).join(', ')

// Local ISO date offset from `now`, keeping template orders inside the live
// 7 / 30 / 90 day dashboard windows without future or ambiguous dates.
function isoDaysAgo(days, now = new Date()) {
  const d = new Date(now)
  d.setHours(12, 0, 0, 0)
  d.setDate(d.getDate() - days)
  return localDay(d)
}

export function entityTemplate(entity, now = new Date()) {
  const d = (days) => isoDaysAgo(days, now)
  const samples = {
    product: [
      ['Wireless Earbuds', '3200', '4800', '103'],
      ['Smart Watch', '5500', '8200', '52'],
      ['Power Bank', '2400', '3500', '52'],
      ['Bluetooth Speaker', '2900', '4200', '36'],
      ['USB-C Hub', '1800', '2600', '29'],
      ['Laptop Stand', '1600', '2400', '20'],
      ['Mechanical Keyboard', '4200', '5100', '26'],
      ['Phone Case', '900', '750', '74'],
      ['Gaming Mouse', '1500', '1750', '42'],
      ['Webcam HD', '2200', '2900', '32'],
    ],
    vendor: [
      ['TechSource Traders', '0300-1234567', 'Wireless Earbuds; Smart Watch; Power Bank'],
      ['Metro Electronics', '0321-7654321', 'Bluetooth Speaker; USB-C Hub; Webcam HD'],
      ['Nova Gadgets', '0333-4567890', 'Mechanical Keyboard; Gaming Mouse'],
      ['Apex Accessories', '0312-9876543', 'Laptop Stand; Phone Case'],
      ['Prime Imports', 'sales@primeimports.pk', 'Wireless Earbuds; Smart Watch; Bluetooth Speaker'],
    ],
    order: [
      // Today (0 days ago)
      ['Wireless Earbuds', 'TechSource Traders', '6', d(0), 'delivered'],
      ['Smart Watch', 'Prime Imports', '2', d(0), 'pending'],
      // Last 7 days (1–6 days ago)
      ['Smart Watch', 'TechSource Traders', '4', d(1), 'delivered'],
      ['Bluetooth Speaker', 'Metro Electronics', '2', d(1), 'returned'],
      ['Power Bank', 'TechSource Traders', '5', d(2), 'delivered'],
      ['Phone Case', 'Apex Accessories', '7', d(2), 'delivered'],
      ['Laptop Stand', 'Apex Accessories', '3', d(3), 'delivered'],
      ['USB-C Hub', 'Metro Electronics', '2', d(3), 'pending'],
      ['Mechanical Keyboard', 'Nova Gadgets', '2', d(4), 'delivered'],
      ['Webcam HD', 'Metro Electronics', '2', d(4), 'delivered'],
      ['Wireless Earbuds', 'Prime Imports', '5', d(5), 'delivered'],
      ['Gaming Mouse', 'Nova Gadgets', '3', d(5), 'delivered'],
      ['USB-C Hub', 'Metro Electronics', '2', d(6), 'returned'],
      // Rest of the 30-day window (7–29 days ago)
      ['Smart Watch', 'Prime Imports', '5', d(7), 'delivered'],
      ['Bluetooth Speaker', 'Metro Electronics', '4', d(8), 'delivered'],
      ['Wireless Earbuds', 'TechSource Traders', '6', d(9), 'delivered'],
      ['Power Bank', 'TechSource Traders', '3', d(10), 'pending'],
      ['Phone Case', 'Apex Accessories', '6', d(11), 'delivered'],
      ['Mechanical Keyboard', 'Nova Gadgets', '1', d(12), 'returned'],
      ['USB-C Hub', 'Metro Electronics', '2', d(13), 'delivered'],
      ['Smart Watch', 'TechSource Traders', '4', d(14), 'delivered'],
      ['Wireless Earbuds', 'Prime Imports', '6', d(15), 'delivered'],
      ['Power Bank', 'TechSource Traders', '5', d(16), 'delivered'],
      ['Bluetooth Speaker', 'Prime Imports', '4', d(17), 'delivered'],
      ['Webcam HD', 'Metro Electronics', '2', d(18), 'delivered'],
      ['Laptop Stand', 'Apex Accessories', '3', d(19), 'delivered'],
      ['Wireless Earbuds', 'TechSource Traders', '7', d(20), 'delivered'],
      ['Mechanical Keyboard', 'Nova Gadgets', '2', d(21), 'delivered'],
      ['Smart Watch', 'Prime Imports', '5', d(22), 'delivered'],
      ['Power Bank', 'TechSource Traders', '4', d(23), 'delivered'],
      ['Wireless Earbuds', 'TechSource Traders', '5', d(24), 'delivered'],
      ['Bluetooth Speaker', 'Metro Electronics', '3', d(24), 'pending'],
      ['Phone Case', 'Apex Accessories', '7', d(25), 'delivered'],
      ['Wireless Earbuds', 'Prime Imports', '3', d(25), 'returned'],
      ['USB-C Hub', 'Metro Electronics', '3', d(26), 'delivered'],
      ['Smart Watch', 'TechSource Traders', '4', d(26), 'delivered'],
      ['Gaming Mouse', 'Nova Gadgets', '2', d(27), 'delivered'],
      ['Laptop Stand', 'Apex Accessories', '3', d(27), 'delivered'],
      ['Power Bank', 'TechSource Traders', '4', d(28), 'delivered'],
      ['Bluetooth Speaker', 'Prime Imports', '3', d(28), 'delivered'],
      ['Wireless Earbuds', 'TechSource Traders', '6', d(29), 'delivered'],
      ['Mechanical Keyboard', 'Nova Gadgets', '2', d(29), 'delivered'],
      ['Webcam HD', 'Metro Electronics', '2', d(29), 'pending'],
      // Previous 30-day baseline (30–59 days ago, drives realistic vs-prev deltas)
      ['Wireless Earbuds', 'TechSource Traders', '7', d(31), 'delivered'],
      ['Smart Watch', 'Prime Imports', '4', d(32), 'delivered'],
      ['Smart Watch', 'TechSource Traders', '3', d(33), 'delivered'],
      ['Power Bank', 'TechSource Traders', '4', d(35), 'delivered'],
      ['Wireless Earbuds', 'Prime Imports', '6', d(36), 'delivered'],
      ['Bluetooth Speaker', 'Metro Electronics', '3', d(37), 'delivered'],
      ['Laptop Stand', 'Apex Accessories', '3', d(38), 'delivered'],
      ['Smart Watch', 'TechSource Traders', '5', d(39), 'delivered'],
      ['USB-C Hub', 'Metro Electronics', '2', d(40), 'delivered'],
      ['Power Bank', 'TechSource Traders', '4', d(41), 'delivered'],
      ['Mechanical Keyboard', 'Nova Gadgets', '2', d(42), 'delivered'],
      ['Wireless Earbuds', 'TechSource Traders', '6', d(43), 'delivered'],
      ['Phone Case', 'Apex Accessories', '5', d(44), 'delivered'],
      ['Bluetooth Speaker', 'Metro Electronics', '2', d(45), 'returned'],
      ['Wireless Earbuds', 'TechSource Traders', '3', d(46), 'pending'],
      ['Laptop Stand', 'Apex Accessories', '2', d(47), 'delivered'],
      ['Mechanical Keyboard', 'Nova Gadgets', '2', d(48), 'delivered'],
      ['Wireless Earbuds', 'Prime Imports', '2', d(49), 'returned'],
      ['Smart Watch', 'Prime Imports', '2', d(50), 'pending'],
      ['USB-C Hub', 'Metro Electronics', '3', d(51), 'delivered'],
      ['Gaming Mouse', 'Nova Gadgets', '3', d(52), 'delivered'],
      ['Bluetooth Speaker', 'Prime Imports', '4', d(53), 'delivered'],
      ['Power Bank', 'TechSource Traders', '4', d(54), 'delivered'],
      ['Webcam HD', 'Metro Electronics', '2', d(55), 'delivered'],
      ['Wireless Earbuds', 'TechSource Traders', '5', d(56), 'delivered'],
      ['Phone Case', 'Apex Accessories', '6', d(56), 'delivered'],
      ['Bluetooth Speaker', 'Prime Imports', '2', d(57), 'pending'],
      ['Smart Watch', 'Prime Imports', '3', d(58), 'delivered'],
      ['Smart Watch', 'TechSource Traders', '4', d(59), 'delivered'],
      // Earlier quarter history (60–82 days ago, fills the 90-day view)
      ['Wireless Earbuds', 'TechSource Traders', '6', d(62), 'delivered'],
      ['Smart Watch', 'TechSource Traders', '3', d(65), 'delivered'],
      ['Power Bank', 'TechSource Traders', '4', d(68), 'delivered'],
      ['Bluetooth Speaker', 'Metro Electronics', '2', d(71), 'returned'],
      ['USB-C Hub', 'Metro Electronics', '3', d(74), 'delivered'],
      ['Laptop Stand', 'Apex Accessories', '2', d(77), 'delivered'],
      ['Mechanical Keyboard', 'Nova Gadgets', '2', d(80), 'delivered'],
      ['Phone Case', 'Apex Accessories', '4', d(82), 'delivered'],
    ],
  }
  const def = ENTITIES[entity]
  const head = def.fields.map((f) => f.label).join(',')
  const body = samples[entity].map((r) => r.join(',')).join('\n')
  return `${head}\n${body}`
}

// One file that fills all three pages at once: a caption row, then that
// section's header row, then its data. Sections import in dependency order no
// matter how they are arranged here.
export function combinedTemplate(now = new Date()) {
  const blocks = [
    ['Products', entityTemplate('product', now)],
    ['Vendors', entityTemplate('vendor', now)],
    ['Orders', entityTemplate('order', now)],
  ]
  return blocks.map(([title, body]) => `${title}\n${body}`).join('\n\n') + '\n'
}
