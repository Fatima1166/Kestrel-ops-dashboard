import { describe, expect, it } from 'vitest'
import { ENTITIES, autoMap, buildCombined, buildImport, combinedTemplate, detectDelimiter, detectEntity, entityTemplate, parseDate, parseDelimited, parseTable, splitSections, toMatrix } from './parse.js'
import { applyStockChanges, stockChangesFor } from './inventory.js'
import { getOrderStatus, getPareto, getProductAnalytics, getProfitByProduct, getReturnRateByProduct, getSalesByVendor, getTopProducts } from './chartData.js'
import { liveMetrics, pctChange } from './metrics.js'

// Dates are built at 10:00 local time, so asserting them through the same
// constructor keeps the tests independent of the machine's timezone.
const local = (y, m, d) => new Date(y, m - 1, d, 10, 0, 0).toISOString()

describe('parseTable', () => {
  it('splits a simple comma file into headers and rows', () => {
    const t = parseTable('Name,Stock\nAlpha,10\nBeta,5\n')
    expect(t).toEqual({ headers: ['Name', 'Stock'], rows: [['Alpha', '10'], ['Beta', '5']] })
  })

  it('handles quoted fields with embedded commas and newlines', () => {
    const t = parseTable('Name,Note\n"We, Inc","line1\nline2"\n')
    expect(t.rows).toEqual([['We, Inc', 'line1\nline2']])
  })

  it('unescapes doubled quotes and normalises CRLF', () => {
    const t = parseTable('A,B\r\n"x""y",2\r\n')
    expect(t.rows).toEqual([['x"y', '2']])
  })

  it('drops blank lines and the BOM', () => {
    const t = parseTable('\uFEFFA,B\n\n1,2\n\n')
    expect(t).toEqual({ headers: ['A', 'B'], rows: [['1', '2']] })
  })

  it('treats a quote in the middle of a cell as plain text', () => {
    // an inch mark used to swallow the rest of the file and merge the rows below
    expect(parseTable('Name,Stock\nLaptop Sleeve 15",30\nMouse,5').rows).toEqual([['Laptop Sleeve 15"', '30'], ['Mouse', '5']])
  })

  it('detects tab and semicolon delimiters', () => {
    expect(detectDelimiter('a\tb\tc')).toBe('\t')
    expect(detectDelimiter('a;b;c')).toBe(';')
    expect(parseTable('a;b\n1;2').rows).toEqual([['1', '2']])
  })

  it('returns an empty table for empty input', () => {
    expect(parseTable('')).toEqual({ headers: [], rows: [] })
  })

  it('parseDelimited keeps trailing empty field on a line', () => {
    expect(parseDelimited('a,b,\n', ',')).toEqual([['a', 'b', '']])
  })
})

describe('autoMap', () => {
  it('matches headers to fields case and punctuation insensitively', () => {
    const map = autoMap(['Product Name', 'Cost Price (Rs)', 'sell Price', 'on hand'], 'product')
    expect(map).toEqual({ name: 0, costPrice: 1, sellingPrice: 2, stock: 3 })
  })

  it('marks unmatched required fields as -1', () => {
    const map = autoMap(['Name', 'Price'], 'product')
    expect(map.costPrice).toBe(-1)
  })
})

describe('buildImport', () => {
  const products = [{ id: 'p1', name: 'Widget' }]
  const vendors = [{ id: 'v1', name: 'Acme' }]
  const run = (entity, csv, ctx = {}) => {
    const { headers, rows } = parseTable(csv)
    return buildImport({ entity, headers, rows, map: autoMap(headers, entity), products, vendors, ...ctx })
  }

  it('coerces product rows to typed payloads', () => {
    const { items, errors } = run('product', 'Name,Cost,Selling,Stock\nWidget,4800,5500,48\nGadget,500,900,7')
    expect(errors).toEqual([])
    expect(items[1]).toEqual({ name: 'Gadget', costPrice: 500, sellingPrice: 900, stock: 7 })
  })

  it('strips currency symbols and thousands separators from prices', () => {
    const { items } = run('product', 'Name,Cost,Selling,Stock\nWatch,"Rs 12,500",18000,2')
    expect(items[0].costPrice).toBe(12500)
  })

  it('reports per-line reasons and keeps the valid rows', () => {
    const { items, errors } = run('product', 'Name,Cost,Selling,Stock\nGood,1,2,3\n,1,2,3\nBad,x,2,3')
    expect(items).toHaveLength(1)
    expect(errors).toHaveLength(2)
    expect(errors[1].line).toBe(4)
    expect(errors[1].reason).toMatch(/cost price/)
  })

  it('fails fast when a required column is not mapped', () => {
    const { headers, rows } = parseTable('Name,Cost\nA,1')
    const r = buildImport({ entity: 'product', headers, rows, map: autoMap(headers, 'product'), products, vendors })
    expect(r.items).toEqual([])
    expect(r.errors[0].reason).toMatch(/No column mapped/)
  })

  it('resolves vendor product names to ids, ignoring unknown ones', () => {
    const { items } = run('vendor', 'Name,Contact,Products\nTech,0300-1,Widget; Ghost')
    expect(items[0]).toEqual({ name: 'Tech', contact: '0300-1', suppliedProductIds: ['p1'] })
  })

  it('requires a contact for vendors', () => {
    const { errors } = run('vendor', 'Name,Contact\nTech,')
    expect(errors[0].reason).toMatch(/contact/)
  })

  it('resolves order references by name and normalises the date', () => {
    const { items, errors } = run('order', 'Product,Vendor,Quantity,Date,Status\nWidget,Acme,2,2026-11-01,Delivered')
    expect(errors).toEqual([])
    expect(items[0]).toMatchObject({ productId: 'p1', vendorId: 'v1', quantity: 2, status: 'delivered' })
    expect(Number(items[0].date.slice(0, 4))).toBe(2026)
  })

  it('skips orders that point at a product or vendor that is not there yet', () => {
    const { items, errors } = run('order', 'Product,Vendor,Quantity,Date,Status\nGhost,Acme,1,2026-11-01,pending')
    expect(items).toHaveLength(0)
    expect(errors[0].reason).toMatch(/not found/)
  })

  it('rejects a quantity below one or a bad status', () => {
    const { errors } = run('order', 'Product,Vendor,Quantity,Date,Status\nWidget,Acme,0,2026-11-01,pending\nWidget,Acme,1,2026-11-01,shipped')
    expect(errors[0].reason).toMatch(/quantity/)
    expect(errors[1].reason).toMatch(/status/)
  })

  it('defaults a missing status to pending', () => {
    const { items } = run('order', 'Product,Vendor,Quantity,Date,Status\nWidget,Acme,1,2026-11-01,')
    expect(items[0].status).toBe('pending')
  })
})

describe('parseDate', () => {
  it('passes an ISO date straight through', () => {
    expect(parseDate('2026-11-05')).toEqual({ iso: local(2026, 11, 5) })
    expect(parseDate('2026-11-05T18:00:00.000Z').iso).toBe(local(2026, 11, 5))
  })

  it('reads a numeric date day first and admits it could have gone either way', () => {
    expect(parseDate('05/11/2026')).toEqual({ iso: local(2026, 11, 5), ambiguous: true })
  })

  it('lets a part above twelve settle the order', () => {
    expect(parseDate('13/05/2026')).toEqual({ iso: local(2026, 5, 13), ambiguous: false })
    expect(parseDate('05/13/2026')).toEqual({ iso: local(2026, 5, 13), ambiguous: false })
  })

  it('expands a two digit year into this century', () => {
    expect(parseDate('1/2/26')).toEqual({ iso: local(2026, 2, 1), ambiguous: true })
  })

  it('understands dot and dash separators', () => {
    expect(parseDate('05.11.2026').iso).toBe(local(2026, 11, 5))
    expect(parseDate('5-11-2026').iso).toBe(local(2026, 11, 5))
  })

  it('rejects a day that does not exist instead of rolling into next month', () => {
    expect(parseDate('2/30/2026')).toEqual({ iso: null }) // no reading makes this valid
    expect(parseDate('31/04/2026')).toEqual({ iso: null })
    expect(parseDate('13/13/2025')).toEqual({ iso: null })
  })

  it('falls back to prose dates and gives up on rubbish', () => {
    expect(parseDate('5 Nov 2026').iso).toBe(local(2026, 11, 5))
    expect(parseDate('').iso).toBeNull()
    expect(parseDate('soon').iso).toBeNull()
  })
})

describe('buildImport warnings', () => {
  const products = [{ id: 'p1', name: 'Widget', costPrice: 100, sellingPrice: 150, stock: 3 }]
  const vendors = [{ id: 'v1', name: 'Acme' }]
  const now = new Date('2026-11-05T00:00:00').getTime()
  const run = (csv) => {
    const { headers, rows } = parseTable(csv)
    return buildImport({ entity: 'order', rows, map: autoMap(headers, 'order'), products, vendors, now })
  }

  it('imports an oversell but says the stock will floor at zero', () => {
    const { items, errors, warnings } = run('Product,Vendor,Quantity,Date,Status\nWidget,Acme,5,2026-11-01,delivered')
    expect(items).toHaveLength(1)
    expect(errors).toEqual([])
    expect(warnings).toHaveLength(1)
    expect(warnings[0]).toMatchObject({ line: 2 })
    expect(warnings[0].reason).toMatch(/ships 5 × Widget but only 3 in stock/)
  })

  it('only warns about oversell on delivered rows, which are the ones that move stock', () => {
    const { warnings } = run('Product,Vendor,Quantity,Date,Status\nWidget,Acme,5,2026-11-01,pending')
    expect(warnings).toEqual([])
  })

  it('flags an order dated ahead of today', () => {
    const { items, warnings } = run('Product,Vendor,Quantity,Date,Status\nWidget,Acme,1,2026-12-01,pending')
    expect(items).toHaveLength(1)
    expect(warnings[0].reason).toMatch(/2026-12-01 is in the future/)
  })

  it('does not flag an order dated today, even in the early hours', () => {
    // the fixture clock is midnight, while every parsed date lands at 10:00
    const today = local(2026, 11, 5).slice(0, 10)
    const { warnings } = run(`Product,Vendor,Quantity,Date,Status\nWidget,Acme,1,${today},pending`)
    expect(warnings).toEqual([])
  })

  it('says which way an ambiguous numeric date was read', () => {
    const { warnings } = run('Product,Vendor,Quantity,Date,Status\nWidget,Acme,1,05/11/2026,pending')
    expect(warnings[0].reason).toMatch(/read as \d{4}-\d{2}-\d{2} \(day first\)/)
  })

  it('keeps its notes out of the payload', () => {
    const { items } = run('Product,Vendor,Quantity,Date,Status\nWidget,Acme,1,05/11/2026,pending')
    expect(items[0]).not.toHaveProperty('ambiguousDate')
    expect(items[0]).toEqual({ productId: 'p1', vendorId: 'v1', quantity: 1, date: local(2026, 11, 5), status: 'pending' })
  })

  it('has nothing to look at in a clean file', () => {
    const { errors, warnings } = run('Product,Vendor,Quantity,Date,Status\nWidget,Acme,2,2026-11-01,delivered')
    expect([errors.length, warnings.length]).toEqual([0, 0])
  })
})

describe('ENTITIES', () => {
  it('declares every field with a name and label', () => {
    for (const e of Object.values(ENTITIES)) {
      for (const f of e.fields) expect(f.name && f.label).toBeTruthy()
    }
  })
})

describe('splitSections', () => {
  it('splits on blank lines', () => {
    const tables = splitSections(toMatrix('Name,Cost,Selling,Stock\nA,1,2,3\n\nName,Contact\nAcme,123\n'))
    expect(tables).toHaveLength(2)
    expect(tables[1].headers).toEqual(['Name', 'Contact'])
    expect(tables[1].rows).toEqual([['Acme', '123']])
  })

  it('uses a lone caption cell as the boundary and remembers the entity', () => {
    const tables = splitSections(toMatrix('Products\nName,Cost,Selling,Stock\nA,1,2,3\n'))
    expect(tables[0]).toMatchObject({ hint: 'product', headers: ['Name', 'Cost', 'Selling', 'Stock'], rows: [['A', '1', '2', '3']] })
  })

  it('splits a repeated header row even with no gap, as an aligned PDF export reads', () => {
    const tables = splitSections(toMatrix('Name,Cost,Selling,Stock\nA,1,2,3\nProduct,Vendor,Quantity,Date,Status\nA,Acme,1,2026-11-01,pending'))
    expect(tables.map((t) => t.headers[0])).toEqual(['Name', 'Product'])
  })

  it('reports each header position so an error can name a real line', () => {
    const tables = splitSections(toMatrix('Products\nName,Cost,Selling,Stock\nA,1,2,3\n\nOrders\nProduct,Vendor,Quantity,Date,Status\nA,Acme,1,2026-11-01,pending'))
    expect(tables.map((t) => t.start)).toEqual([1, 5]) // zero-based matrix rows
  })
})

describe('detectEntity', () => {
  it('recognises each entity by its required columns', () => {
    expect(detectEntity(['Name', 'Cost Price', 'Selling Price', 'Stock'])?.entity).toBe('product')
    expect(detectEntity(['Name', 'Contact', 'Products Supplied (optional)'])?.entity).toBe('vendor')
    expect(detectEntity(['Product', 'Vendor', 'Quantity', 'Date', 'Status'])?.entity).toBe('order')
  })

  it('returns nothing for a header that fits no entity', () => {
    expect(detectEntity(['Monday', 'Colour'])).toBeNull()
  })
})

describe('buildCombined', () => {
  const file = [
    'Products',
    'Name,Cost,Selling,Stock',
    'Widget,4800,5500,48',
    'Gizmo,500,900,7',
    '',
    'Vendors',
    'Name,Contact,Products Supplied',
    'Acme,0300-1112223,Widget; Gizmo',
    '',
    'Orders',
    'Product,Vendor,Quantity,Date,Status',
    'Widget,Acme,2,2026-11-01,delivered',
    'Gizmo,Acme,1,2026-11-02,pending',
  ].join('\n')

  it('builds all three entities out of one file', () => {
    const r = buildCombined({ text: file })
    expect(r.errors).toEqual([])
    expect(r.products).toHaveLength(2)
    expect(r.vendors).toHaveLength(1)
    expect(r.orders).toHaveLength(2)
    expect(r.orders[0]).toEqual({ productName: 'Widget', vendorName: 'Acme', quantity: 2, status: 'delivered', date: r.orders[0].date })
  })

  it('keeps names so ids can be minted later, and links vendors to products by name', () => {
    const r = buildCombined({ text: file })
    expect(r.vendors[0].suppliedNames).toEqual(['Widget', 'Gizmo'])
  })

  it('loads sections in dependency order whatever the file order', () => {
    const shuffled = file.split('\n\n').reverse().join('\n\n')
    const r = buildCombined({ text: shuffled })
    expect(r.sections.map((s) => s.entity)).toEqual(['product', 'vendor', 'order'])
    expect(r.orders).toHaveLength(2)
  })

  it('accepts a single entity file as a one-section combined import', () => {
    const r = buildCombined({ text: 'Name,Cost,Selling,Stock\nWidget,4800,5500,48' })
    expect(r.products).toHaveLength(1)
    expect(r.vendors).toHaveLength(0)
  })

  it('reuses catalogue names already in the dashboard instead of duplicating them', () => {
    const r = buildCombined({ text: file, products: [{ id: 'p1', name: 'widget' }], vendors: [] })
    expect(r.products.map((p) => p.name)).toEqual(['Gizmo'])
    expect(r.skipped.product).toBe(1)
    expect(r.orders).toHaveLength(2) // the existing widget is still a valid target
  })

  it('points an order at a product that only exists in the dashboard', () => {
    const r = buildCombined({
      text: 'Orders\nProduct,Vendor,Quantity,Date,Status\nWidget,Acme,1,2026-11-01,pending',
      products: [{ id: 'p1', name: 'Widget' }],
      vendors: [{ id: 'v1', name: 'Acme' }],
    })
    expect(r.errors).toEqual([])
    expect(r.orders).toHaveLength(1)
  })

  it('reports a bad row with its absolute line in the file', () => {
    const r = buildCombined({ text: `${file}\nGhost,Acme,1,2026-11-03,pending` })
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0].line).toBe(14)
    expect(r.errors[0].reason).toMatch(/not in this file or the dashboard/)
  })

  it('rejects a section whose columns cannot be recognised', () => {
    const r = buildCombined({ text: 'Junk\nMonday,Colour\n1,red' })
    expect(r.products).toHaveLength(0)
    expect(r.errors[0].reason).toMatch(/Unrecognised section/)
  })

  it('carries the same order warnings over to a combined file', () => {
    const r = buildCombined({
      text: [
        'Products',
        'Name,Cost,Selling,Stock',
        'Widget,100,150,2',
        '',
        'Vendors',
        'Name,Contact',
        'Acme,0300-1112223',
        '',
        'Orders',
        'Product,Vendor,Quantity,Date,Status',
        'Widget,Acme,5,2026-11-01,delivered',
      ].join('\n'),
      now: new Date('2026-11-05T00:00:00').getTime(),
    })
    expect(r.errors).toEqual([])
    expect(r.orders).toHaveLength(1) // the odd row still imports
    expect(r.warnings.map((w) => w.reason)).toEqual([expect.stringMatching(/only 2 in stock/)])
    expect(r.warnings[0].entity).toBe('order')
  })

  it('tracks cumulative stock across multiple delivered orders in a combined file', () => {
    const r = buildCombined({
      text: [
        'Products',
        'Name,Cost,Selling,Stock',
        'Widget,100,150,10',
        '',
        'Vendors',
        'Name,Contact',
        'Acme,0300-1112223',
        '',
        'Orders',
        'Product,Vendor,Quantity,Date,Status',
        'Widget,Acme,8,2026-11-01,delivered',
        'Widget,Acme,5,2026-11-02,delivered',
      ].join('\n'),
      now: new Date('2026-11-05T00:00:00').getTime(),
    })
    expect(r.errors).toEqual([])
    expect(r.orders).toHaveLength(2)
    expect(r.warnings.map((w) => w.reason)).toEqual([expect.stringMatching(/ships 5 × Widget but only 2 in stock/)])
  })

  it('round-trips its own download template cleanly and populates every chart', () => {
    const now = new Date('2026-12-20T12:00:00')
    const r = buildCombined({ text: combinedTemplate(now), now: now.getTime() })
    expect(r.errors).toEqual([])
    expect(r.warnings).toEqual([])
    expect([r.products.length, r.vendors.length, r.orders.length]).toEqual([10, 5, 80])

    // Simulate IMPORT_ALL (ids, price snapshots, and inventory changes)
    const products0 = r.products.map((p, i) => ({ ...p, id: `p${1001 + i}` }))
    const idOf = (list, name) => list.find((x) => x.name === name).id
    const vendors = r.vendors.map((v, i) => ({
      id: `v${1001 + i}`,
      name: v.name,
      contact: v.contact,
      suppliedProductIds: v.suppliedNames.map((n) => idOf(products0, n)),
    }))
    const orders = r.orders.map((o, i) => {
      const productId = idOf(products0, o.productName)
      const p = products0.find((x) => x.id === productId)
      return {
        id: `ORD-${1001 + i}`,
        productId,
        vendorId: idOf(vendors, o.vendorName),
        quantity: o.quantity,
        date: o.date,
        status: o.status,
        unitPrice: p.sellingPrice,
        unitCost: p.costPrice,
      }
    })
    const products = applyStockChanges(products0, stockChangesFor(orders))
    expect(products.every((p) => p.stock > 0)).toBe(true)

    const m30 = liveMetrics({ orders, products, range: 30, now })
    expect(m30.today.count).toBeGreaterThan(0)
    expect(pctChange(m30.cur.sales, m30.prev.sales)).not.toBeNull()
    expect(m30.trend.filter((d) => d.count > 0)).toHaveLength(30)
    expect(getOrderStatus(m30.orders).every((s) => s.value > 0)).toBe(true)
    expect(getSalesByVendor(m30.orders, products, vendors)).toHaveLength(5)
    expect(getTopProducts(m30.orders, products, 5)).toHaveLength(5)
    const pnl = getProfitByProduct(m30.orders, products)
    expect(pnl).toHaveLength(8)
    expect(pnl.some((x) => x.profit > 0) && pnl.some((x) => x.profit < 0)).toBe(true)
    const paretoClasses = new Set(getPareto(m30.orders, products, 30).map((x) => x.abc))
    expect(paretoClasses).toEqual(new Set(['A', 'B', 'C']))
    const runways = getProductAnalytics(m30.orders, products, 30).filter((x) => x.daysToStockout !== null).map((x) => x.daysToStockout)
    expect(runways.some((d) => d <= 14)).toBe(true)
    expect(runways.some((d) => d > 14 && d <= 30)).toBe(true)
    expect(runways.some((d) => d > 30)).toBe(true)
    const returns = getReturnRateByProduct(m30.orders, products, 30)
    expect(returns.some((x) => x.returnRate >= 20)).toBe(true)
    expect(returns.some((x) => x.returnRate >= 10 && x.returnRate < 20)).toBe(true)

    // Individual entity templates also import cleanly in sequence
    const pTab = parseTable(entityTemplate('product', now))
    const pr = buildImport({ entity: 'product', rows: pTab.rows, map: autoMap(pTab.headers, 'product'), now: now.getTime() })
    expect(pr.errors).toEqual([])
    const vTab = parseTable(entityTemplate('vendor', now))
    const vr = buildImport({ entity: 'vendor', rows: vTab.rows, map: autoMap(vTab.headers, 'vendor'), products: products0, now: now.getTime() })
    expect(vr.errors).toEqual([])
    const oTab = parseTable(entityTemplate('order', now))
    const or = buildImport({ entity: 'order', rows: oTab.rows, map: autoMap(oTab.headers, 'order'), products: products0, vendors, now: now.getTime() })
    expect(or.errors).toEqual([])
    expect(or.warnings).toEqual([])
  })
})
