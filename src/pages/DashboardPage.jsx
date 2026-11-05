import { useState } from 'react'
import { Upload } from 'lucide-react'
import DateRangeFilter from '../components/DateRangeFilter.jsx'
import ImportPanel from '../components/ImportPanel.jsx'
import { Button, PageHeader } from '../components/ui.jsx'
import {
  MarginScatterChart,
  KPICards,
  MetricsStrip,
  OrderStatusChart,
  ParetoChart,
  ProfitLossChart,
  ReturnRateChart,
  SalesTrendChart,
  StockoutChart,
  TopProductsChart,
  VendorSalesChart,
} from '../components/Charts.jsx'
import { useData } from '../context/DataContext.jsx'

export default function DashboardPage() {
  const { range } = useData()
  const [importing, setImporting] = useState(false)
  return (
    <div className="space-y-5">
      {/* one period control for the whole page: KPI cards and every chart below read from it */}
      <PageHeader title="Operations overview" subtitle={`Delivered results for the last ${range} days · sales exclude pending and returned orders`}>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setImporting(true)}>
            <Upload size={16} strokeWidth={1.75} />Import data
          </Button>
          <DateRangeFilter />
        </div>
      </PageHeader>
      <KPICards />
      <MetricsStrip />
      <SalesTrendChart />
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <ProfitLossChart />
        <VendorSalesChart />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <OrderStatusChart />
        <TopProductsChart />
      </div>
      {/* inventory and concentration analytics: all four read the same filtered window */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <StockoutChart />
        <ParetoChart />
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
        <MarginScatterChart />
        <ReturnRateChart />
      </div>
      {importing && <ImportPanel onClose={() => setImporting(false)} />}
    </div>
  )
}
