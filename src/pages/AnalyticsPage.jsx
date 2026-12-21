import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Upload } from 'lucide-react'
import DateRangeFilter from '../components/DateRangeFilter.jsx'
import ImportPanel from '../components/ImportPanel.jsx'
import WelcomeHero from '../components/WelcomeHero.jsx'
import { Button, PageHeader } from '../components/ui.jsx'
import {
  AnalyticsKPICards,
  MarginScatterChart,
  ParetoChart,
  ReturnRateChart,
  SkuHealthTable,
  StockoutChart,
} from '../components/Charts.jsx'
import { useData } from '../context/DataContext.jsx'

export default function AnalyticsPage() {
  const { range, orders } = useData()
  const [importing, setImporting] = useState(false)

  return (
    <div className="space-y-5">
      <PageHeader title="Inventory & risk analytics" subtitle={`Stock runway, SKU margins, ABC concentration & return rates for the last ${range} days`}>
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-card px-3 py-2 text-[13px] font-medium text-ink2 transition-colors hover:border-strong hover:bg-hover hover:text-ink"
          >
            <ArrowLeft size={14} strokeWidth={1.75} />Executive overview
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
          <AnalyticsKPICards />
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-6"><StockoutChart /></div>
            <div className="xl:col-span-6"><ParetoChart /></div>
          </div>
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
            <div className="xl:col-span-6"><MarginScatterChart /></div>
            <div className="xl:col-span-6"><ReturnRateChart /></div>
          </div>
          <SkuHealthTable />
        </>
      )}

      {importing && <ImportPanel onClose={() => setImporting(false)} />}
    </div>
  )
}
