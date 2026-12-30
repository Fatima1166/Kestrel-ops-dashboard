import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.jsx'
import { AuthProvider } from './components/AuthGate.jsx'
import ErrorBoundary from './components/ErrorBoundary.jsx'
import { applyTheme, getSavedTheme } from './utils/theme.js'
import './index.css'

applyTheme(getSavedTheme())

// The boundary sits outside AuthProvider so a malformed snapshot or crash shows
// a recovery screen instead of a blank page.
ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <ErrorBoundary>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ErrorBoundary>
    </BrowserRouter>
  </React.StrictMode>
)
