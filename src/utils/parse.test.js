import { describe, expect, it } from 'vitest'
import { ENTITIES, autoMap, buildImport, detectDelimiter, parseDelimited, parseTable } from './parse.js'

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

describe('ENTITIES', () => {
  it('declares every field with a name and label', () => {
    for (const e of Object.values(ENTITIES)) {
      for (const f of e.fields) expect(f.name && f.label).toBeTruthy()
    }
  })
})
