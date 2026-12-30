import { useNavigate } from 'react-router-dom'
import { BarChart3, Plus, Sparkles, Upload } from 'lucide-react'
import { Button, Card } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { buildCombined, combinedTemplate } from '../utils/parse.js'

export default function WelcomeHero({ onImport }) {
  const { products, vendors, dispatch, notify } = useData()
  const navigate = useNavigate()
  const hasCatalog = products.length > 0

  const loadSample = () => {
    const parsed = buildCombined({ text: combinedTemplate(), products, vendors })
    dispatch({
      type: 'IMPORT_ALL',
      payload: { products: parsed.products, vendors: parsed.vendors, orders: parsed.orders },
    })
    notify(`Loaded ${parsed.products.length} products, ${parsed.vendors.length} vendors and ${parsed.orders.length} orders`)
  }

  return (
    <Card className="rise relative overflow-hidden p-8 sm:p-10" style={{ '--i': 1 }}>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full opacity-25 blur-2xl"
        style={{ background: 'radial-gradient(circle, rgb(var(--c-accent)), transparent 70%)' }}
      />
      <div className="relative flex flex-col items-start justify-between gap-6 lg:flex-row lg:items-center">
        <div className="max-w-xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-[11px] font-semibold text-accent">
            <BarChart3 size={13} strokeWidth={2} />
            {hasCatalog ? `${products.length} products` : 'Get started'}
          </span>
          <h2 className="mt-3 text-[22px] font-semibold tracking-[-0.02em] text-ink">
            {hasCatalog ? 'Add your first orders' : 'Import your data'}
          </h2>
          <p className="mt-2 text-[13px] leading-relaxed text-ink2">
            {hasCatalog
              ? 'Record an order or upload a CSV to unlock trends and stock insights.'
              : 'Upload a CSV or PDF with your catalog and orders, or load sample data.'}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <Button onClick={onImport}>
            <Upload size={16} strokeWidth={1.75} />Import CSV / PDF
          </Button>
          {hasCatalog ? (
            <Button variant="outline" onClick={() => navigate('/orders?new=1')}>
              <Plus size={16} strokeWidth={1.75} />Add Order
            </Button>
          ) : (
            <Button variant="outline" onClick={loadSample}>
              <Sparkles size={16} strokeWidth={1.75} />Load sample data
            </Button>
          )}
        </div>
      </div>
    </Card>
  )
}
