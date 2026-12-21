import { Component } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'
import { clearState } from '../utils/storage'
import { Button } from './ui.jsx'

const SW = 1.75

/**
 * Last line of defence. Data here comes from localStorage and from files someone
 * typed by hand, so a bad value can throw during render — and without a boundary
 * that blank screen survives a refresh, because the same snapshot loads again.
 * The escape hatch is offered right there on the fallback.
 */
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props)
    this.state = { error: null }
  }

  static getDerivedStateFromError(error) {
    return { error }
  }

  componentDidCatch(error, info) {
    // eslint reports console.log as noise, but a swallowed render error is worse.
    console.error('Unhandled render error', error, info?.componentStack)
  }

  render() {
    if (!this.state.error) return this.props.children
    return (
      <main className="grid min-h-screen place-items-center bg-app p-6">
        <div className="w-full max-w-md rounded-2xl border border-line bg-card p-6 shadow-card">
          <div className="mb-3 flex items-center gap-2 text-badTx">
            <AlertTriangle size={18} strokeWidth={SW} />
            <h1 className="text-sm font-semibold">Something broke while drawing the dashboard</h1>
          </div>
          <p className="mb-1 text-xs text-ink2">
            Your data is untouched — this is the screen that failed, not the numbers.
          </p>
          <pre className="mb-4 max-h-32 overflow-auto rounded-lg bg-subtle p-2 text-[11px] leading-relaxed text-mute">
            {String(this.state.error?.message ?? this.state.error)}
          </pre>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => window.location.reload()}>
              <RotateCcw size={16} strokeWidth={SW} />Reload
            </Button>
            <Button
              variant="outline"
              onClick={async () => {
                try { await clearState() } catch { /* reload anyway if backend is unreachable */ }
                window.location.reload()
              }}
            >
              <RotateCcw size={16} strokeWidth={SW} />Clear saved data and reload
            </Button>
          </div>
        </div>
      </main>
    )
  }
}
