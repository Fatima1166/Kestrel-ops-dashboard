import DateRangeFilter from '../components/DateRangeFilter.jsx'
import { KPICards, MetricsStrip, OrderStatusChart, ProfitLossChart, SalesTrendChart, TopProductsChart, VendorSalesChart } from '../components/Charts.jsx'
import { PageHeader } from '../components/ui.jsx'
import { useData } from '../context/DataContext.jsx'

export default function DashboardPage() {
  const { range } = useData()
  return (
    <div className="space-y-5">
      {/* one period control for the whole page: KPI cards and every chart below read from it */}
      <PageHeader title="Operations overview" subtitle={`Delivered results for the last ${range} days · sales exclude pending and returned orders`}>
        <DateRangeFilter />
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
    </div>
  )
}
