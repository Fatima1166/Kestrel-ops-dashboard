import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import AuthGate from './components/AuthGate.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { DataProvider } from './context/DataContext.jsx'
import { applyTheme, getSavedTheme } from './utils/theme.js'
import './index.css'

applyTheme(getSavedTheme())

// The boundary sits outside the provider on purpose: a malformed persisted
// snapshot throws while the reducer is loading, and only a boundary above it
// can turn that into a screen with a way out instead of a blank page.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <AuthGate>
          <DataProvider>
            <App />
          </DataProvider>
        </AuthGate>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
)
