import { useMemo, useState } from 'react'
import { endOfDay, format, parseISO, startOfDay, startOfWeek, subDays } from 'date-fns'
import { Download, Printer } from 'lucide-react'
import { Button, Card, Input, PageHeader, Select, SegmentedControl, Table } from '../components/ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { summarize } from '../utils/chartData.js'
import { buildCsv, downloadCsv } from '../utils/csv.js'
import { formatCurrency, formatKpiCurrency } from '../utils/format.js'

const TYPES = [
  { value: 'daily', label: 'Daily' }, { value: 'weekly', label: 'Weekly' }, { value: 'monthly', label: 'Monthly' },
  { value: 'product', label: 'Product-wise' }, { value: 'vendor', label: 'Vendor-wise' },
]
const LABELS = { daily: 'Date', weekly: 'Week starting', monthly: 'Month', product: 'Product', vendor: 'Vendor' }
const iso = (d) => format(d, 'yyyy-MM-dd')

export default function ReportsPage() {
  const { orders, products, vendors } = useData()
  const [f, setF] = useState({ from: iso(subDays(new Date(), 29)), to: iso(new Date()), vendorId: '', productId: '', type: 'daily' })
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e?.target ? e.target.value : e }))

  const { rows, totals } = useMemo(() => {
    const from = f.from ? startOfDay(parseISO(f.from)) : null
    const to = f.to ? endOfDay(parseISO(f.to)) : null
    const pm = Object.fromEntries(products.map((p) => [p.id, p.name]))
    const vm = Object.fromEntries(vendors.map((v) => [v.id, v.name]))
    const filtered = orders.filter((o) => {
      const d = parseISO(o.date)
      return (!from || d >= from) && (!to || d <= to) && (!f.vendorId || o.vendorId === f.vendorId) && (!f.productId || o.productId === f.productId)
    })
    const keyOf = {
      daily: (o) => iso(parseISO(o.date)),
      weekly: (o) => iso(startOfWeek(parseISO(o.date), { weekStartsOn: 1 })),
      monthly: (o) => format(parseISO(o.date), 'yyyy-MM'),
      product: (o) => pm[o.productId] ?? 'Deleted product',
      vendor: (o) => vm[o.vendorId] ?? 'Deleted vendor',
    }[f.type]
    const groups = {}
    for (const o of filtered) (groups[keyOf(o)] ??= []).push(o)
    const out = Object.entries(groups).map(([label, list]) => ({ label, ...summarize(list, products) }))
    const timeBased = ['daily', 'weekly', 'monthly'].includes(f.type)
    out.sort((a, b) => (timeBased ? b.label.localeCompare(a.label) : b.sales - a.sales))
    return { rows: out, totals: summarize(filtered, products) }
  }, [orders, products, vendors, f])

  const columns = [
    { key: 'label', label: LABELS[f.type] },
    { key: 'count', label: 'Orders', right: true },
    { key: 'sales', label: 'Sales', right: true, render: (r) => formatCurrency(r.sales) },
    { key: 'pipeline', label: 'Pending', right: true, render: (r) => formatCurrency(r.pipeline) },
    { key: 'cost', label: 'Cost', right: true, render: (r) => formatCurrency(r.cost) },
    { key: 'netProfit', label: 'Net Profit', right: true, render: (r) => <span className={r.netProfit >= 0 ? 'text-ok' : 'text-bad'}>{formatCurrency(r.netProfit)}</span> },
    { key: 'loss', label: 'Loss', right: true, render: (r) => <span className={r.loss > 0 ? 'text-bad' : ''}>{formatCurrency(r.loss)}</span> },
  ]
  const exportCsv = () => downloadCsv(buildCsv(rows, [
    { label: LABELS[f.type], value: (r) => r.label }, { label: 'Orders', value: (r) => r.count },
    { label: 'Sales', value: (r) => r.sales }, { label: 'Pending Pipeline', value: (r) => r.pipeline },
    { label: 'Cost', value: (r) => r.cost }, { label: 'Net Profit', value: (r) => r.netProfit },
    { label: 'Loss', value: (r) => r.loss },
  ]))
  const summary = [['Sales', totals.sales], ['Pending', totals.pipeline], ['Cost', totals.cost], ['Net Profit', totals.netProfit], ['Loss', totals.loss]]
  const invalidRange = Boolean(f.from && f.to && f.from > f.to)

  return (
    <>
      <PageHeader title="Reports" subtitle="Date, product & vendor reports" />
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <Card className="rise no-print w-full space-y-4 p-5 lg:w-[280px] lg:shrink-0" style={{ '--i': 1 }}>
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">Filters</h2>
          <Input id="r-from" label="Date from" type="date" value={f.from} onChange={set('from')} />
          <Input id="r-to" label="Date to" type="date" value={f.to} onChange={set('to')} />
          <Select id="r-vendor" label="Vendor" placeholder="All vendors" value={f.vendorId} onChange={set('vendorId')} options={vendors.map((v) => ({ value: v.id, label: v.name }))} />
          <Select id="r-product" label="Product" placeholder="All products" value={f.productId} onChange={set('productId')} options={products.map((p) => ({ value: p.id, label: p.name }))} />
          <div>
            <span className="mb-1.5 block text-xs font-medium text-ink2">Report type</span>
            <SegmentedControl className="flex-wrap" options={TYPES} value={f.type} onChange={set('type')} />
          </div>
          {invalidRange && <p className="text-xs text-bad">“From” is after “to”, so no dates fall in this range.</p>}
          <p className="border-t border-line pt-3 text-[11px] leading-relaxed text-mute">
            Sales = delivered orders only. Pending = booked revenue that has not shipped. Returned orders add their cost to Loss and reduce Net Profit.
          </p>
        </Card>
        <div className="min-w-0 flex-1 space-y-5">
          <Card className="rise" hover style={{ '--i': 2 }}>
            <div className="no-print flex items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div>
                <h2 className="text-sm font-semibold tracking-[-0.01em] text-ink">Period summary</h2>
                <p className="mt-0.5 text-[11px] text-mute">{rows.length} {rows.length === 1 ? 'group' : 'groups'} in range</p>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" onClick={exportCsv}><Download size={15} strokeWidth={1.75} />Export CSV</Button>
                <Button variant="outline" onClick={() => window.print()}><Printer size={15} strokeWidth={1.75} />Print PDF</Button>
              </div>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-5">
              {summary.map(([label, value], i) => (
                <div key={label} title={`${label}: ${formatCurrency(value)}`} className={`px-5 py-4 ${i < summary.length - 1 ? 'sm:border-r border-line' : ''}`}>
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</p>
                  <p className={`mt-1.5 text-[19px] font-semibold tracking-[-0.025em] ${label === 'Loss' && value > 0 ? 'text-bad' : label === 'Net Profit' ? (value >= 0 ? 'text-ok' : 'text-bad') : 'text-ink'}`}>{formatKpiCurrency(value)}</p>
                </div>
              ))}
            </div>
          </Card>
          <Card className="rise overflow-hidden" style={{ '--i': 3 }}><Table columns={columns} rows={rows} empty="No orders match these filters." /></Card>
        </div>
      </div>
    </>
  )
}
