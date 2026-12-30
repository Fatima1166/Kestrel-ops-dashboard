import { useMemo, useState } from 'react'
import { Link2, Plus, Trophy, Users, Wallet } from 'lucide-react'
import { ACTIONS_COL, Button, FormPanel, PageHeader, RowActions } from '../components/ui.jsx'
import DataTable from '../components/DataTable.jsx'
import PageKPICards from '../components/PageKPICards.jsx'
import { useData } from '../context/DataContext.jsx'
import { summarize } from '../utils/chartData.js'
import { formatCurrency, formatKpiCount, formatKpiCurrency, formatPercent } from '../utils/format.js'
import { normalizeName } from '../utils/parse.js'

function validate(v, vendors, editingId) {
  const e = {}
  const name = v.name.trim()
  const key = normalizeName(name)
  if (!name) e.name = 'Enter a vendor name.'
  else if (key && vendors.some((x) => x.id !== editingId && normalizeName(x.name) === key)) {
    e.name = 'A vendor with this name already exists.'
  }
  if (!v.contact.trim()) e.contact = 'Enter a contact number or email.'
  return e
}
const initials = (name) => name.split(/\s+/).slice(0, 2).map((w) => w[0]).join('').toUpperCase()

export default function VendorsPage() {
  const { vendors, products, orders, dispatch, notify, removeWithUndo } = useData()
  const [panel, setPanel] = useState(null)

  // All-time figures, labelled as such: the dashboard period control does not
  // apply here, and mixing the two windows in one column was misleading.
  const rows = useMemo(
    () => vendors.map((v) => {
      const t = summarize(orders.filter((o) => o.vendorId === v.id), products)
      return { ...v, supplied: v.suppliedProductIds.length, orders: t.count, sales: t.sales }
    }),
    [vendors, orders, products]
  )

  const kpis = useMemo(() => {
    const activeVendors = rows.filter((r) => r.orders > 0).length
    const totalOrders = rows.reduce((s, r) => s + r.orders, 0)
    const totalSales = rows.reduce((s, r) => s + r.sales, 0)
    const totalSupplied = rows.reduce((s, r) => s + r.supplied, 0)
    const avgSupplied = vendors.length ? (totalSupplied / vendors.length).toFixed(1) : '0'
    const topVendor = rows.reduce((best, r) => (r.sales > (best?.sales ?? 0) ? r : best), null)
    const topShare = topVendor && totalSales > 0 ? (topVendor.sales / totalSales) * 100 : 0

    return [
      {
        label: 'Total Vendors',
        value: vendors.length,
        hint: `${formatKpiCount(activeVendors)} active`,
        badge: vendors.length ? (activeVendors === vendors.length ? 'All active' : `${vendors.length - activeVendors} idle`) : undefined,
        badgeTone: activeVendors === vendors.length && vendors.length > 0 ? 'ok' : 'neutral',
        icon: Users,
        color: '#B85C2D',
        title: `${vendors.length.toLocaleString('en-US')} vendors`,
      },
      {
        label: 'Delivered Sales',
        value: totalSales,
        format: formatKpiCurrency,
        hint: `${formatKpiCount(totalOrders)} orders`,
        badge: activeVendors > 0 ? 'All time' : undefined,
        badgeTone: 'ok',
        icon: Wallet,
        color: '#477A63',
        title: `Delivered sales: ${formatCurrency(totalSales)} across ${totalOrders.toLocaleString('en-US')} orders`,
      },
      {
        label: 'Products Linked',
        value: totalSupplied,
        hint: `${avgSupplied} avg per vendor`,
        icon: Link2,
        color: '#B9752F',
        title: `${totalSupplied.toLocaleString('en-US')} product links`,
      },
      {
        label: 'Top Vendor',
        value: topVendor?.name ?? '—',
        hint: topVendor ? formatKpiCurrency(topVendor.sales) : 'No sales yet',
        badge: topVendor && topShare > 0 ? formatPercent(topShare) : undefined,
        badgeTone: 'ok',
        icon: Trophy,
        color: '#B85C2D',
        title: topVendor ? `${topVendor.name}: ${formatCurrency(topVendor.sales)} (${formatPercent(topShare)})` : undefined,
      },
    ]
  }, [rows, vendors.length])
  // Labels carry the unit and the optional-ness the validator enforces, so nobody
  // has to submit a blank form to learn what a field is for.
  const fields = [
    { name: 'name', label: 'Vendor name', required: true, props: { placeholder: 'e.g. TechSource Traders' } },
    { name: 'contact', label: 'Phone or email', required: true, hint: 'How the team reaches this supplier', props: { placeholder: 'e.g. 0300 1234567' } },
    {
      name: 'suppliedProductIds',
      label: 'Products supplied',
      type: 'multi',
      hint: 'Optional — tick the catalogue items this vendor sells you',
      options: products.map((p) => ({ value: p.id, label: p.name })),
    },
  ]

  const save = (v) => {
    const payload = { name: v.name.trim(), contact: v.contact.trim(), suppliedProductIds: v.suppliedProductIds }
    if (panel.item) dispatch({ type: 'EDIT', entity: 'vendor', payload: { ...payload, id: panel.item.id } })
    else dispatch({ type: 'ADD', entity: 'vendor', payload })
    notify(panel.item ? 'Vendor updated' : 'Vendor added')
    setPanel(null)
  }
  const remove = (v) => {
    // deleting a vendor cascades to its orders
    if (!window.confirm(`Delete ${v.name}? Its orders will be removed too.`)) return
    removeWithUndo({ type: 'DELETE', entity: 'vendor', id: v.id }, `Vendor ${v.name}`)
  }

  const columns = [
    {
      key: 'name',
      label: 'Vendor',
      render: (v) => (
        <span className="flex items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent-soft text-[11px] font-semibold text-accent">
            {initials(v.name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium text-ink">{v.name}</span>
            {/* contact rides along as a subline so the table keeps six readable columns */}
            <span className="block truncate text-[11px] text-mute">{v.contact}</span>
          </span>
        </span>
      ),
    },
    { key: 'supplied', label: 'Products Supplied', right: true },
    { key: 'orders', label: 'Orders', right: true },
    { key: 'sales', label: 'Delivered Sales (all time)', right: true, render: (v) => formatCurrency(v.sales) },
    { ...ACTIONS_COL, render: (v) => <RowActions onEdit={() => setPanel({ item: v })} onDelete={() => remove(v)} /> },
  ]

  return (
    <>
      <PageHeader title="Vendors" subtitle={`${formatKpiCount(vendors.length)} vendors`}>
        <Button onClick={() => setPanel({})}><Plus size={16} strokeWidth={1.75} />Add Vendor</Button>
      </PageHeader>
      <PageKPICards items={kpis} />
      <DataTable
        columns={columns}
        rows={rows}
        empty="No vendors yet. Add a vendor to start recording orders."
        searchKeys={['name', 'contact', 'id']}
        searchPlaceholder="Search vendors…"
      />
      {panel && (
        <FormPanel
          title={panel.item ? 'Edit vendor' : 'Add vendor'}
          submitLabel={panel.item ? 'Save changes' : 'Add vendor'}
          fields={fields}
          initial={panel.item ? { name: panel.item.name, contact: panel.item.contact, suppliedProductIds: panel.item.suppliedProductIds } : { name: '', contact: '', suppliedProductIds: [] }}
          validate={(v) => validate(v, vendors, panel.item?.id)}
          onSubmit={save}
          onClose={() => setPanel(null)}
        />
      )}
    </>
  )
}
