import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { CheckCircle2, Clock, Plus, RotateCcw, ShoppingCart } from 'lucide-react'
import { ACTIONS_COL, Badge, Button, FormPanel, PageHeader, RowActions } from '../components/ui.jsx'
import DataTable from '../components/DataTable.jsx'
import PageKPICards from '../components/PageKPICards.jsx'
import { useData } from '../context/DataContext.jsx'
import { calc, summarize } from '../utils/chartData.js'
import { availableStock } from '../utils/inventory.js'
import { formatCurrency, formatDate, formatKpiCount, formatKpiCurrency, formatPercent } from '../utils/format.js'

const STATUS = [{ value: 'pending', label: 'Pending' }, { value: 'delivered', label: 'Delivered' }, { value: 'returned', label: 'Returned' }]
const TONE = { delivered: 'ok', pending: 'warn', returned: 'bad' }
const titleCase = (s) => s[0].toUpperCase() + s.slice(1)
const today = () => formatDate(new Date(), 'yyyy-MM-dd')

export default function OrdersPage() {
  const { orders, products, vendors, dispatch, notify, removeWithUndo } = useData()
  const [params, setParams] = useSearchParams()
  const [panel, setPanel] = useState(params.get('new') ? {} : null)
  const statusParam = params.get('status') ?? ''
  const initialFilters = useMemo(() => (statusParam ? { status: statusParam } : {}), [statusParam])

  const pm = useMemo(() => Object.fromEntries(products.map((p) => [p.id, p])), [products])
  const vm = useMemo(() => Object.fromEntries(vendors.map((v) => [v.id, v])), [vendors])
  const rows = useMemo(
    () => orders.map((o) => ({ ...o, product: pm[o.productId]?.name ?? 'Deleted product', vendor: vm[o.vendorId]?.name ?? 'Deleted vendor', ...calc(o, pm[o.productId]) }))
      .sort((a, b) => b.date.localeCompare(a.date)),
    [orders, pm, vm]
  )

  const kpis = useMemo(() => {
    const s = summarize(orders, products)
    const totalUnits = orders.reduce((acc, o) => acc + (Number(o.quantity) || 0), 0)
    const delRate = s.count ? (s.delivered / s.count) * 100 : 0
    const retRate = s.count ? (s.returned / s.count) * 100 : 0
    const toggleStatus = (next) => {
      const p = new URLSearchParams(params)
      if (!next || statusParam === next) p.delete('status')
      else p.set('status', next)
      setParams(p, { replace: true })
    }
    return [
      {
        label: 'Total Orders',
        value: s.count,
        hint: `${formatKpiCount(totalUnits)} units`,
        badge: s.count ? formatKpiCurrency(s.netProfit) : undefined,
        badgeTone: s.netProfit >= 0 ? 'ok' : 'bad',
        icon: ShoppingCart,
        color: '#B85C2D',
        active: false,
        title: `${s.count.toLocaleString('en-US')} orders · net profit ${formatCurrency(s.netProfit)}`,
        onClick: () => toggleStatus(''),
      },
      {
        label: 'Delivered',
        value: s.delivered,
        hint: formatKpiCurrency(s.sales),
        badge: s.count ? formatPercent(delRate) : undefined,
        badgeTone: 'ok',
        icon: CheckCircle2,
        color: '#477A63',
        active: statusParam === 'delivered',
        title: `${s.delivered.toLocaleString('en-US')} delivered · ${formatCurrency(s.sales)}`,
        onClick: () => toggleStatus('delivered'),
      },
      {
        label: 'Pending',
        value: s.pending,
        hint: formatKpiCurrency(s.pipeline),
        badge: s.pending > 0 ? 'Open' : undefined,
        badgeTone: 'warn',
        icon: Clock,
        color: '#B9752F',
        active: statusParam === 'pending',
        title: `${s.pending.toLocaleString('en-US')} pending · ${formatCurrency(s.pipeline)}`,
        onClick: () => toggleStatus('pending'),
      },
      {
        label: 'Returned',
        value: s.returned,
        hint: formatKpiCurrency(s.returnedCost),
        badge: s.count ? formatPercent(retRate) : undefined,
        badgeTone: retRate > 10 ? 'bad' : 'neutral',
        icon: RotateCcw,
        color: '#C94F45',
        active: statusParam === 'returned',
        title: `${s.returned.toLocaleString('en-US')} returned · ${formatCurrency(s.returnedCost)} cost`,
        onClick: () => toggleStatus('returned'),
      },
    ]
  }, [orders, products, params, statusParam, setParams])

  // Pending orders have not shipped, so only delivered ones draw down stock.
  function validate(v) {
    const e = {}
    const product = pm[v.productId]
    const qtyRaw = String(v.quantity ?? '').trim()
    const qty = Number(qtyRaw)
    if (!v.productId) e.productId = 'Select a product.'
    if (!v.vendorId) e.vendorId = 'Select a vendor.'
    if (qtyRaw === '' || !Number.isFinite(qty) || !Number.isInteger(qty) || qty < 1) {
      e.quantity = 'Enter a whole number of 1 or more.'
    } else if (v.status === 'delivered' && product) {
      const max = availableStock(product, panel?.item)
      if (qty > max) e.quantity = max === 0 ? `${product.name} is out of stock.` : `Only ${max} in stock for ${product.name}.`
    }
    if (!v.date) e.date = 'Select a date.'
    else if (v.date > today()) e.date = 'Pick today or an earlier date.'
    if (!v.status) e.status = 'Select a status.'
    return e
  }

  // An empty select is not a validation error, so its placeholder has to say why
  // there is nothing to choose.
  const fields = [
    { name: 'productId', label: 'Product', type: 'select', required: true, placeholder: products.length ? 'Choose a product…' : 'No products yet — add one first', options: products.map((p) => ({ value: p.id, label: p.name })) },
    { name: 'vendorId', label: 'Vendor', type: 'select', required: true, placeholder: vendors.length ? 'Choose a vendor…' : 'No vendors yet — add one first', options: vendors.map((v) => ({ value: v.id, label: v.name })) },
    { name: 'quantity', label: 'Quantity', type: 'number', required: true, hint: 'Units in this order', props: { min: 1 } },
    { name: 'date', label: 'Order date', type: 'date', required: true, props: { max: today() } },
    { name: 'status', label: 'Status', type: 'select', required: true, hint: 'Delivered takes units out of stock, returned puts them back, pending touches neither', options: STATUS },
  ]
  const close = () => { setPanel(null); if (params.get('new')) setParams({}) }

  const save = (v) => {
    const payload = { productId: v.productId, vendorId: v.vendorId, quantity: Number(v.quantity), date: new Date(`${v.date}T10:00:00`).toISOString(), status: v.status }
    if (panel.item) dispatch({ type: 'EDIT', entity: 'order', payload: { ...payload, id: panel.item.id } })
    else dispatch({ type: 'ADD', entity: 'order', payload })
    notify(panel.item ? 'Order updated' : 'Order added')
    close()
  }
  const remove = (o) => {
    if (!window.confirm(`Delete order ${o.id}?`)) return
    removeWithUndo({ type: 'DELETE', entity: 'order', id: o.id }, `Order ${o.id}`)
  }
  const initial = panel?.item
    ? { productId: panel.item.productId, vendorId: panel.item.vendorId, quantity: String(panel.item.quantity), date: formatDate(panel.item.date, 'yyyy-MM-dd'), status: panel.item.status }
    : { productId: '', vendorId: '', quantity: '1', date: today(), status: 'pending' }

  const columns = [
    { key: 'id', label: 'Order ID' },
    { key: 'date', label: 'Date', render: (o) => formatDate(o.date) },
    { key: 'product', label: 'Product' },
    { key: 'vendor', label: 'Vendor' },
    { key: 'quantity', label: 'Qty', right: true },
    // The money comes off the order's own snapshot, so the price it was booked at
    // is shown next to it — otherwise a repriced product makes this row look wrong.
    {
      key: 'sales',
      label: 'Sales',
      right: true,
      render: (o) => (
        <span className="whitespace-nowrap">
          {formatCurrency(o.sales)}
          {o.unitPrice != null && (
            <span className="ml-1.5 text-[11px] text-mute" title={`Booked at ${formatCurrency(o.unitPrice)} a unit. Repricing the product does not change this order.`}>
              @ {formatCurrency(o.unitPrice)}
            </span>
          )}
        </span>
      ),
    },
    { key: 'profit', label: 'Profit', right: true, render: (o) => <span className={o.profit >= 0 ? 'text-ok' : 'text-bad'}>{formatCurrency(o.profit)}</span> },
    { key: 'status', label: 'Status', render: (o) => <Badge tone={TONE[o.status]}><span className="h-1.5 w-1.5 rounded-full bg-current opacity-60" />{titleCase(o.status)}</Badge> },
    { ...ACTIONS_COL, render: (o) => <RowActions onEdit={() => setPanel({ item: o })} onDelete={() => remove(o)} /> },
  ]

  return (
    <>
      <PageHeader title="Orders" subtitle={`${formatKpiCount(orders.length)} orders`}>
        <Button onClick={() => setPanel({})}><Plus size={16} strokeWidth={1.75} />Add Order</Button>
      </PageHeader>
      <PageKPICards items={kpis} />
      <DataTable
        columns={columns}
        rows={rows}
        empty="No orders yet. Add an order to see sales and profit."
        searchKeys={['id', 'product', 'vendor', 'status']}
        searchPlaceholder="Search order ID, product, vendor…"
        initialFilters={initialFilters}
        filters={[
          { key: 'status', label: 'Status', allLabel: 'All statuses', options: STATUS },
          { key: 'vendorId', label: 'Vendor', allLabel: 'All vendors', options: vendors.map((v) => ({ value: v.id, label: v.name })) },
          { key: 'productId', label: 'Product', allLabel: 'All products', options: products.map((p) => ({ value: p.id, label: p.name })) },
        ]}
      />
      {panel && (
        <FormPanel
          title={panel.item ? 'Edit order' : 'Add order'}
          submitLabel={panel.item ? 'Save changes' : 'Add order'}
          fields={fields}
          initial={initial}
          validate={validate}
          onSubmit={save}
          onClose={close}
        />
      )}
    </>
  )
}
