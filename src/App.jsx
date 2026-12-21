import { lazy } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Layout from './components/Layout.jsx'

// Route-level code splitting: each page ships as its own chunk, and recharts
// lives in a shared chunk (see vite.config.js), so the table pages never pay
// for the chart library. The <Suspense> boundary sits in Layout around <Outlet/>.
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'))
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'))
const VendorsPage = lazy(() => import('./pages/VendorsPage.jsx'))
const OrdersPage = lazy(() => import('./pages/OrdersPage.jsx'))
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'))

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<DashboardPage />} />
        <Route path="analytics" element={<AnalyticsPage />} />
        <Route path="products" element={<ProductsPage />} />
        <Route path="vendors" element={<VendorsPage />} />
        <Route path="orders" element={<OrdersPage />} />
        <Route path="reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
