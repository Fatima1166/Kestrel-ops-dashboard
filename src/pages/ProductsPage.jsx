import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, Boxes, Package, Percent, Plus } from 'lucide-react'
import { ACTIONS_COL, Badge, Button, FormPanel, PageHeader, RowActions } from '../components/ui.jsx'
import DataTable from '../components/DataTable.jsx'
import PageKPICards from '../components/PageKPICards.jsx'
import { useData } from '../context/DataContext.jsx'
import { formatCurrency, formatKpiCount, formatKpiCurrency, formatPercent } from '../utils/format.js'
import { normalizeName } from '../utils/parse.js'

const LOW_STOCK = 10

const FIELDS = [
  { name: 'name', label: 'Product name', required: true, props: { placeholder: 'e.g. Wireless Earbuds' } },
  { name: 'costPrice', label: 'Cost price (Rs)', type: 'number', required: true, props: { step: 'any', placeholder: 'e.g. 4500' } },
  { name: 'sellingPrice', label: 'Selling price (Rs)', type: 'number', required: true, props: { step: 'any', placeholder: 'e.g. 6000' } },
  // the one field that is not obvious: it moves by itself as orders change status
  { name: 'stock', label: 'Stock on hand', type: 'number', required: true, hint: 'Units on the shelf. Delivered orders reduce it, returns put them back.', props: { step: '1', placeholder: 'e.g. 40' } },
]
const EMPTY = { name: '', costPrice: '', sellingPrice: '', stock: '' }
const margin = (p) => (p.sellingPrice ? ((p.sellingPrice - p.costPrice) / p.sellingPrice) * 100 : 0)
const stockState = (p) => (p.stock === 0 ? 'out' : p.stock <= LOW_STOCK ? 'low' : 'in')
const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()
// 50 units reads as a full shelf; anything above is capped so the meter stays comparable.
const stockPct = (p) => Math.min(100, (p.stock / 50) * 100)
const STOCK_COLOR = { in: '#477A63', low: '#B9752F', out: '#C94F45' }
const STOCK_FILTER = [
  { value: 'in', label: `In stock (over ${LOW_STOCK})` },
  { value: 'low', label: `Low (1–${LOW_STOCK})` },
  { value: 'out', label: 'Out of stock' },
]

function validate(v, products, editingId) {
  const e = {}
  const name = v.name.trim()
  const key = normalizeName(name)
  if (!name) e.name = 'Enter a product name.'
  else if (key && products.some((p) => p.id !== editingId && normalizeName(p.name) === key)) {
    e.name = 'A product with this name already exists.'
  }
  for (const k of ['costPrice', 'sellingPrice']) {
    const raw = String(v[k] ?? '').trim()
    const num = Number(raw)
    if (raw === '' || !Number.isFinite(num) || num < 0) e[k] = 'Enter a number of 0 or more.'
  }
  const stockRaw = String(v.stock ?? '').trim()
  const stockNum = Number(stockRaw)
  if (stockRaw === '' || !Number.isFinite(stockNum) || !Number.isInteger(stockNum) || stockNum < 0) {
    e.stock = 'Enter a whole number of 0 or more.'
  }
  return e
}

export default function ProductsPage() {
  const { products, dispatch, notify, removeWithUndo } = useData()
  const [params] = useSearchParams()
  const [panel, setPanel] = useState(null)
  const [stockFilter, setStockFilter] = useState('')
  const initialQuery = params.get('search') ?? ''
  const initialFilters = useMemo(() => (stockFilter ? { stockState: stockFilter } : {}), [stockFilter])

  const kpis = useMemo(() => {
    const totalUnits = products.reduce((s, p) => s + (Number(p.stock) || 0), 0)
    const costValue = products.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.costPrice) || 0), 0)
    const retailValue = products.reduce((s, p) => s + (Number(p.stock) || 0) * (Number(p.sellingPrice) || 0), 0)
    const avgMargin = products.length ? products.reduce((s, p) => s + margin(p), 0) / products.length : 0
    const healthyMargin = products.filter((p) => margin(p) > 20).length
    const outCount = products.filter((p) => p.stock === 0).length
    const lowCount = products.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK).length
    const toggleStock = (next) => setStockFilter((prev) => (!next || prev === next ? '' : next))
    const alertTarget = outCount > 0 ? 'out' : lowCount > 0 ? 'low' : ''

    return [
      {
        label: 'Total Products',
        value: products.length,
        hint: `${formatKpiCount(totalUnits)} units`,
        badge: products.length ? `${formatKpiCount(products.length - outCount - lowCount)} healthy` : undefined,
        badgeTone: 'ok',
        icon: Package,
        color: '#B85C2D',
        title: `${products.length.toLocaleString('en-US')} products · ${totalUnits.toLocaleString('en-US')} units on hand`,
        onClick: () => toggleStock(''),
      },
      {
        label: 'Inventory Value',
        value: costValue,
        format: formatKpiCurrency,
        hint: `Retail ${formatKpiCurrency(retailValue)}`,
        badge: retailValue > costValue ? `+${formatKpiCurrency(retailValue - costValue)}` : undefined,
        badgeTone: 'ok',
        icon: Boxes,
        color: '#477A63',
        title: `Cost ${formatCurrency(costValue)} · Retail ${formatCurrency(retailValue)}`,
      },
      {
        label: 'Avg Margin',
        value: avgMargin,
        format: formatPercent,
        hint: `${healthyMargin} of ${products.length} > 20%`,
        badge: avgMargin > 20 ? 'Healthy' : avgMargin >= 5 ? 'Thin' : products.length ? 'Low' : undefined,
        badgeTone: avgMargin > 20 ? 'ok' : avgMargin >= 5 ? 'warn' : 'bad',
        icon: Percent,
        color: '#B9752F',
        title: `Average margin: ${formatPercent(avgMargin)}`,
      },
      {
        label: 'Low / Out of Stock',
        value: lowCount + outCount,
        hint: `${lowCount} low · ${outCount} out`,
        badge: outCount > 0 ? 'Restock' : lowCount > 0 ? 'Watch' : products.length ? 'OK' : undefined,
        badgeTone: outCount > 0 ? 'bad' : lowCount > 0 ? 'warn' : 'ok',
        icon: AlertTriangle,
        color: outCount > 0 ? '#C94F45' : lowCount > 0 ? '#B9752F' : '#477A63',
        active: Boolean(stockFilter && (stockFilter === 'out' || stockFilter === 'low')),
        title: `${lowCount} low stock · ${outCount} out of stock`,
        onClick: alertTarget ? () => toggleStock(alertTarget) : undefined,
      },
    ]
  }, [products, stockFilter])

  const save = (v) => {
    const payload = { name: v.name.trim(), costPrice: Number(v.costPrice), sellingPrice: Number(v.sellingPrice), stock: Number(v.stock) }
    if (panel.item) dispatch({ type: 'EDIT', entity: 'product', payload: { ...payload, id: panel.item.id } })
    else dispatch({ type: 'ADD', entity: 'product', payload })
    notify(panel.item ? 'Product updated' : 'Product added')
    setPanel(null)
  }
  const remove = (p) => {
    // deleting a product cascades to its orders, so confirm first and lean on Undo after
    if (!window.confirm(`Delete ${p.name}? Its orders will be removed too.`)) return
    removeWithUndo({ type: 'DELETE', entity: 'product', id: p.id }, `Product ${p.name}`)
  }

  const columns = [
    {
      key: 'name',
      label: 'Product',
      render: (p) => (
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-subtle text-[11px] font-semibold tracking-[0.02em] text-ink2 ring-1 ring-inset ring-line">
            {initials(p.name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium text-ink">{p.name}</span>
            <span className="block text-[11px] text-mute">{p.id.toUpperCase()}</span>
          </span>
        </span>
      ),
    },
    { key: 'costPrice', label: 'Cost Price', right: true, render: (p) => formatCurrency(p.costPrice) },
    { key: 'sellingPrice', label: 'Selling Price', right: true, render: (p) => formatCurrency(p.sellingPrice) },
    { key: 'margin', label: 'Margin %', sort: margin, render: (p) => <Badge tone={margin(p) > 20 ? 'ok' : margin(p) >= 5 ? 'warn' : 'bad'}>{formatPercent(margin(p))}</Badge> },
    {
      key: 'stock',
      label: 'Stock',
      right: true,
      render: (p) => {
        const s = stockState(p)
        return (
          <span className="inline-flex items-center justify-end gap-2.5">
            <span className="w-16">
              <span className={`block text-right text-sm ${s === 'out' ? 'font-medium text-bad' : 'text-ink'}`}>{p.stock}</span>
              <span className="mt-1 block h-1 overflow-hidden rounded-full bg-line">
                <span
                  className="block h-full rounded-full transition-[width] duration-500 ease-out"
                  style={{ width: `${stockPct(p)}%`, background: STOCK_COLOR[s] }}
                />
              </span>
            </span>
            {s !== 'in' && <Badge tone={s === 'out' ? 'bad' : 'warn'}>{s === 'out' ? 'Out of stock' : 'Low'}</Badge>}
          </span>
        )
      },
    },
    { ...ACTIONS_COL, render: (p) => <RowActions onEdit={() => setPanel({ item: p })} onDelete={() => remove(p)} /> },
  ]

  return (
    <>
      <PageHeader title="Products" subtitle={`${formatKpiCount(products.length)} products`}>
        <Button onClick={() => setPanel({})}><Plus size={16} strokeWidth={1.75} />Add Product</Button>
      </PageHeader>
      <PageKPICards items={kpis} />
      <DataTable
        columns={columns}
        rows={products}
        empty="No products yet. Add a product to start recording orders."
        searchKeys={['name', 'id']}
        searchPlaceholder="Search products…"
        initialQuery={initialQuery}
        initialFilters={initialFilters}
        filters={[{ key: 'stockState', label: 'Stock', allLabel: 'Any stock level', options: STOCK_FILTER, accessor: stockState }]}
      />
      {panel && (
        <FormPanel
          title={panel.item ? 'Edit product' : 'Add product'}
          submitLabel={panel.item ? 'Save changes' : 'Add product'}
          fields={FIELDS}
          initial={panel.item ? Object.fromEntries(FIELDS.map((f) => [f.name, String(panel.item[f.name])])) : EMPTY}
          validate={(v) => validate(v, products, panel.item?.id)}
          onSubmit={save}
          onClose={() => setPanel(null)}
        />
      )}
    </>
  )
}
