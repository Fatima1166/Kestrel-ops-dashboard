import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Upload } from 'lucide-react'
import DateRangeFilter from '../components/DateRangeFilter.jsx'
import ImportPanel from '../components/ImportPanel.jsx'
import WelcomeHero from '../components/WelcomeHero.jsx'
import { Button, PageHeader } from '../components/ui.jsx'
import {
  KPICards,
  MetricsStrip,
  OrderStatusChart,
  ProfitLossChart,
  SalesTrendChart,
  TopProductsChart,
  VendorSalesChart,
} from '../components/Charts.jsx'
import { useData } from '../context/DataContext.jsx'

export default function DashboardPage() {
  const { range, orders } = useData()
  const [importing, setImporting] = useState(false)

  return (
    <div className="space-y-5">
      <PageHeader title="Executive overview" subtitle={`Revenue, profit & fulfillment for the last ${range} days · sales exclude pending and returned orders`}>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/analytics"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 text-[13px] font-medium text-ink2 transition-colors hover:border-strong hover:bg-hover hover:text-ink"
          >
            Inventory & Analytics <ArrowRight size={14} strokeWidth={1.75} />
          </Link>
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Upload size={16} strokeWidth={1.75} />Import data
          </Button>
          <DateRangeFilter />
        </div>
      </PageHeader>

      {!orders.length ? (
        <WelcomeHero onImport={() => setImporting(true)} />
      ) : (
        <>
          <KPICards />
          <MetricsStrip />
          <SalesTrendChart />
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-7"><ProfitLossChart /></div>
            <div className="xl:col-span-5"><VendorSalesChart /></div>
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-5"><OrderStatusChart /></div>
            <div className="xl:col-span-7"><TopProductsChart /></div>
          </div>
        </>
      )}

      {importing && <ImportPanel onClose={() => setImporting(false)} />}
    </div>
  )
}
