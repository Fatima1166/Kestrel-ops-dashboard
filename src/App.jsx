import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { RequireAuth, useAuth } from './components/AuthGate.jsx'
import Layout from './components/Layout.jsx'
import { DataProvider } from './context/DataContext.jsx'
import { PageSkeleton } from './components/ui.jsx'

// Route-level code splitting keeps heavy chunks (Three.js on the Home page and
// Recharts on analytics pages) out of routes that don't need them.
const HomePage = lazy(() => import('./pages/HomePage.jsx'))
const DashboardPage = lazy(() => import('./pages/DashboardPage.jsx'))
const AnalyticsPage = lazy(() => import('./pages/AnalyticsPage.jsx'))
const ProductsPage = lazy(() => import('./pages/ProductsPage.jsx'))
const VendorsPage = lazy(() => import('./pages/VendorsPage.jsx'))
const OrdersPage = lazy(() => import('./pages/OrdersPage.jsx'))
const ReportsPage = lazy(() => import('./pages/ReportsPage.jsx'))

function ProtectedWorkspace() {
  const { user } = useAuth()
  // Keying DataProvider by user.id guarantees zero stale state leaks when switching accounts.
  return (
    <DataProvider key={user?.id}>
      <Layout />
    </DataProvider>
  )
}

function FullPageLoader() {
  return (
    <div className="min-h-screen bg-app p-6">
      <PageSkeleton />
    </div>
  )
}

export default function App() {
  return (
    <Suspense fallback={<FullPageLoader />}>
      <Routes>
        <Route path="/" element={<HomePage />} />

        <Route
          element={
            <RequireAuth>
              <ProtectedWorkspace />
            </RequireAuth>
          }
        >
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="analytics" element={<AnalyticsPage />} />
          <Route path="products" element={<ProductsPage />} />
          <Route path="vendors" element={<VendorsPage />} />
          <Route path="orders" element={<OrdersPage />} />
          <Route path="reports" element={<ReportsPage />} />
        </Route>

        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Suspense>
  )
}
