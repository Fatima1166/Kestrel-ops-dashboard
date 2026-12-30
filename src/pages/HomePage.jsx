import { useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Box,
  CheckCircle2,
  Database,
  Layers,
  Lock,
  LogOut,
  Moon,
  Move3d,
  ShieldCheck,
  Sun,
  TrendingUp,
  Upload,
  Users,
  X,
} from 'lucide-react'
import { useAuth } from '../components/AuthGate.jsx'
import { BRAND, Logomark } from '../components/BrandMark.jsx'
import { GoogleButton, GoogleSetupModal } from '../components/GoogleButton.jsx'
import HeroScene3D from '../components/HeroScene3D.jsx'
import { applyTheme, getSavedTheme } from '../utils/theme.js'

const SCENE_MODES = [
  {
    id: 'overview',
    label: 'Revenue',
    icon: BarChart3,
    caption: 'Live revenue & order flow',
  },
  {
    id: 'inventory',
    label: 'Inventory',
    icon: Box,
    caption: 'Stock levels & reorder status',
  },
  {
    id: 'multiuser',
    label: 'Workspaces',
    icon: Users,
    caption: 'Dedicated team workspaces',
  },
]

const FEATURES = [
  {
    icon: Users,
    title: 'Private workspaces',
    text: 'Every account keeps its own products, vendors, and orders.',
    tone: 'bg-infoBg text-infoTx',
  },
  {
    icon: ShieldCheck,
    title: 'One-click sign in',
    text: 'Access your dashboard securely with your Google account.',
    tone: 'bg-okBg text-okTx',
  },
  {
    icon: TrendingUp,
    title: 'Live profit analytics',
    text: 'Track sales, net margin, returns, and trends automatically.',
    tone: 'bg-warnBg text-warnTx',
  },
  {
    icon: Layers,
    title: 'Smart inventory',
    text: 'Stock updates automatically as orders ship or return.',
    tone: 'bg-accent-soft text-accent',
  },
  {
    icon: Upload,
    title: 'Fast bulk import',
    text: 'Import products, vendors, and orders from one CSV or PDF.',
    tone: 'bg-okBg text-okTx',
  },
  {
    icon: Database,
    title: 'Reports & exports',
    text: 'Filter by date or supplier and export CSV or PDF anytime.',
    tone: 'bg-infoBg text-infoTx',
  },
]

const STEPS = [
  {
    step: '01',
    title: 'Sign in with Google',
    text: 'Your private workspace is ready instantly.',
  },
  {
    step: '02',
    title: 'Add your catalog',
    text: 'Import a CSV or load sample data to explore.',
  },
  {
    step: '03',
    title: 'Track performance',
    text: 'Monitor profit, stock, and vendors in real time.',
  },
]

const OAUTH_ERRORS = {
  google_not_configured: 'Google sign-in is not configured yet.',
  google_cancelled: 'Google sign-in was cancelled.',
  google_state: 'Session expired. Please try again.',
  google_email: 'Google could not verify your email address.',
  google_failed: 'Could not complete Google sign-in. Please try again.',
}

function safeNext(value) {
  if (!value || typeof value !== 'string') return '/dashboard'
  const v = value.trim()
  if (!v.startsWith('/') || v.startsWith('//') || v.includes('\\')) return '/dashboard'
  return v
}

function DashboardPreview3D() {
  const frameRef = useRef(null)
  const onMove = (e) => {
    if (!frameRef.current) return
    const r = frameRef.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5
    const y = (e.clientY - r.top) / r.height - 0.5
    frameRef.current.style.transform = `perspective(1400px) rotateY(${x * 8}deg) rotateX(${-y * 6}deg)`
  }
  const onLeave = () => {
    if (frameRef.current) frameRef.current.style.transform = 'perspective(1400px) rotateY(-3deg) rotateX(4deg)'
  }

  return (
    <div onPointerMove={onMove} onPointerLeave={onLeave} className="relative mx-auto max-w-5xl py-4">
      <div
        ref={frameRef}
        style={{
          transform: 'perspective(1400px) rotateY(-3deg) rotateX(4deg)',
          transition: 'transform 380ms cubic-bezier(0.16, 1, 0.3, 1)',
          transformStyle: 'preserve-3d',
        }}
        className="rounded-3xl border border-line bg-card/95 p-4 shadow-lift sm:p-6"
      >
        <div className="mb-5 flex items-center justify-between border-b border-line pb-3.5">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-bad/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-warn/60" />
            <span className="h-2.5 w-2.5 rounded-full bg-ok/60" />
            <span className="ml-2 text-[11.5px] font-medium text-mute">{BRAND}</span>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-okBg px-2.5 py-0.5 text-[10.5px] font-semibold text-okTx">
            <span className="h-1.5 w-1.5 rounded-full bg-ok" /> Live
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" style={{ transform: 'translateZ(18px)' }}>
          {[
            { label: 'Sales', val: 'Rs 1.5M', delta: '+18.4%' },
            { label: 'Net Profit', val: 'Rs 412K', delta: '+24.1%' },
            { label: 'Net Margin', val: '27.8%', delta: '+2.3 pp' },
            { label: 'Return Rate', val: '3.2%', delta: '-1.1 pp' },
          ].map((k) => (
            <div key={k.label} className="rounded-2xl border border-line bg-subtle/60 p-3.5 shadow-sm">
              <p className="text-[11px] font-medium text-mute">{k.label}</p>
              <p className="mt-1.5 text-[19px] font-semibold tracking-[-0.02em] text-ink">{k.val}</p>
              <p className="mt-1 text-[11px] font-medium text-okTx">{k.delta}</p>
            </div>
          ))}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-12" style={{ transform: 'translateZ(26px)' }}>
          <div className="rounded-2xl border border-line bg-subtle/40 p-4 lg:col-span-8">
            <div className="mb-3 flex items-center justify-between">
              <p className="text-[12.5px] font-semibold text-ink">Sales &amp; Profit</p>
              <span className="text-[11px] text-mute">30 days</span>
            </div>
            <svg viewBox="0 0 520 140" className="h-32 w-full" aria-hidden="true">
              <defs>
                <linearGradient id="pv-sales" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgb(var(--c-accent))" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="rgb(var(--c-accent))" stopOpacity="0" />
                </linearGradient>
                <linearGradient id="pv-profit" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="rgb(var(--c-ok))" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="rgb(var(--c-ok))" stopOpacity="0" />
                </linearGradient>
              </defs>
              {[30, 65, 100, 130].map((y) => (
                <line key={y} x1="0" x2="520" y1={y} y2={y} stroke="var(--grid)" strokeWidth="1" />
              ))}
              <path
                d="M0 112 C45 104, 72 78, 118 82 C164 86, 198 48, 250 56 C300 64, 336 30, 392 38 C438 44, 474 20, 520 16 L520 140 L0 140 Z"
                fill="url(#pv-sales)"
              />
              <path
                d="M0 112 C45 104, 72 78, 118 82 C164 86, 198 48, 250 56 C300 64, 336 30, 392 38 C438 44, 474 20, 520 16"
                fill="none"
                stroke="rgb(var(--c-accent))"
                strokeWidth="2.6"
                strokeLinecap="round"
                pathLength="1"
                className="spark-line"
              />
              <path
                d="M0 124 C50 118, 84 98, 132 104 C182 110, 224 80, 272 86 C320 92, 360 66, 412 72 C454 76, 488 58, 520 52 L520 140 L0 140 Z"
                fill="url(#pv-profit)"
              />
              <path
                d="M0 124 C50 118, 84 98, 132 104 C182 110, 224 80, 272 86 C320 92, 360 66, 412 72 C454 76, 488 58, 520 52"
                fill="none"
                stroke="rgb(var(--c-ok))"
                strokeWidth="2.2"
                strokeLinecap="round"
                pathLength="1"
                className="spark-line"
              />
            </svg>
          </div>
          <div className="rounded-2xl border border-line bg-subtle/40 p-4 lg:col-span-4">
            <p className="mb-3 text-[12.5px] font-semibold text-ink">Top Vendors</p>
            <div className="space-y-3">
              {[
                { name: 'TechSource Traders', pct: 84, color: 'bg-accent' },
                { name: 'Indus Supply', pct: 62, color: 'bg-ok' },
                { name: 'Apex Distribution', pct: 46, color: 'bg-warn' },
                { name: 'Karachi Goods', pct: 28, color: 'bg-accent/55' },
              ].map((v) => (
                <div key={v.name}>
                  <div className="mb-1 flex justify-between text-[11px]">
                    <span className="font-medium text-ink2">{v.name}</span>
                    <span className="text-mute">{v.pct}%</span>
                  </div>
                  <div className="h-2 overflow-hidden rounded-full bg-hover">
                    <div className={`h-full rounded-full ${v.color}`} style={{ width: `${v.pct}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function HomePage() {
  const { user, logout } = useAuth()
  const [params, setParams] = useSearchParams()
  const [theme, setTheme] = useState(getSavedTheme)
  const [sceneMode, setSceneMode] = useState('overview')
  const [showSetup, setShowSetup] = useState(false)
  const [oauthErr, setOauthErr] = useState('')

  const errorKey = params.get('error')
  const nextPath = safeNext(params.get('next'))

  useEffect(() => {
    if (errorKey && OAUTH_ERRORS[errorKey]) {
      setOauthErr(OAUTH_ERRORS[errorKey])
      if (errorKey === 'google_not_configured') setShowSetup(true)
    }
  }, [errorKey])

  const dismissError = () => {
    setOauthErr('')
    const nextParams = new URLSearchParams(params)
    nextParams.delete('error')
    setParams(nextParams, { replace: true })
  }

  const toggleTheme = () => setTheme((prev) => applyTheme(prev === 'dark' ? 'light' : 'dark'))
  const activeModeMeta = SCENE_MODES.find((m) => m.id === sceneMode) || SCENE_MODES[0]

  return (
    <div className="app-shell min-h-screen overflow-x-clip bg-app text-ink">
      <header className="sticky top-0 z-40 border-b border-line/80 bg-card/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-2.5">
            <Logomark id="home-logo" className="h-8 w-8 shrink-0" />
            <span className="text-[15px] font-semibold tracking-[-0.015em] text-ink">{BRAND}</span>
          </Link>

          <nav aria-label="Primary" className="hidden items-center gap-7 text-[13px] font-medium text-ink2 md:flex">
            <a href="#preview" className="transition hover:text-accent">Overview</a>
            <a href="#features" className="transition hover:text-accent">Features</a>
            <a href="#workflow" className="transition hover:text-accent">How it works</a>
          </nav>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
              className="grid h-9 w-9 place-items-center rounded-xl border border-line bg-card text-ink2 transition hover:border-strong hover:bg-hover hover:text-ink"
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            {user ? (
              <>
                <button
                  type="button"
                  onClick={logout}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-card px-3.5 py-2 text-[13px] font-medium text-ink2 transition hover:border-strong hover:bg-hover hover:text-ink"
                >
                  <LogOut size={15} />
                  <span className="hidden sm:inline">Sign out</span>
                </button>
                <Link
                  to="/dashboard"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-accent px-4 py-2 text-[13px] font-medium text-white shadow-card transition hover:bg-accent-dark"
                >
                  Dashboard <ArrowRight size={15} />
                </Link>
              </>
            ) : (
              <GoogleButton
                next={nextPath}
                label="Continue with Google"
                className="px-3.5 py-2 text-[13px]"
                onNeedsSetup={() => setShowSetup(true)}
              />
            )}
          </div>
        </div>
      </header>

      <main>
        {oauthErr && (
          <div className="mx-auto max-w-7xl px-5 pt-4 sm:px-8">
            <div role="alert" className="flex items-start justify-between gap-3 rounded-2xl border border-bad/25 bg-badBg px-4 py-3 text-[13px] text-badTx shadow-sm">
              <div className="flex items-start gap-2.5">
                <AlertCircle size={17} className="mt-0.5 shrink-0" />
                <span>{oauthErr}</span>
              </div>
              <button
                type="button"
                onClick={dismissError}
                aria-label="Dismiss message"
                className="rounded-lg p-1 hover:bg-bad/10"
              >
                <X size={15} />
              </button>
            </div>
          </div>
        )}

        <section id="model" className="relative mx-auto max-w-7xl scroll-mt-20 px-5 pb-14 pt-7 sm:px-8 lg:pb-20 lg:pt-10">
          <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-8">
            <div className="rise lg:col-span-5" style={{ '--i': 0 }}>
              <span className="inline-flex items-center gap-2 rounded-full border border-accent/25 bg-accent-soft px-3.5 py-1 text-[11.5px] font-semibold text-accent">
                Operations Platform
              </span>
              <h1 className="mt-5 text-[38px] font-bold leading-[1.06] tracking-[-0.035em] text-ink sm:text-[48px] lg:text-[52px]">
                Orders, stock &amp; profit{' '}
                <span className="bg-gradient-to-r from-accent via-[#d4834f] to-ok bg-clip-text text-transparent">
                  in clear focus.
                </span>
              </h1>
              <p className="mt-5 max-w-md text-[15px] leading-relaxed text-ink2">
                Track sales, manage inventory, and monitor vendor performance from one real-time dashboard.
              </p>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                {user ? (
                  <>
                    <Link
                      to="/dashboard"
                      className="inline-flex items-center justify-center gap-2 rounded-xl bg-accent px-6 py-3 text-[14px] font-medium text-white shadow-card transition hover:bg-accent-dark"
                    >
                      Open Dashboard <ArrowRight size={16} />
                    </Link>
                    <a
                      href="#features"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-card px-5 py-3 text-[14px] font-medium text-ink2 transition hover:border-strong hover:bg-hover hover:text-ink"
                    >
                      Features
                    </a>
                  </>
                ) : (
                  <>
                    <GoogleButton
                      variant="hero"
                      next={nextPath}
                      className="px-6 py-3 text-[14px]"
                      onNeedsSetup={() => setShowSetup(true)}
                    />
                    <a
                      href="#preview"
                      className="inline-flex items-center justify-center gap-2 rounded-xl border border-line bg-card px-5 py-3 text-[14px] font-medium text-ink2 transition hover:border-strong hover:bg-hover hover:text-ink"
                    >
                      See preview <ArrowRight size={15} />
                    </a>
                  </>
                )}
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-5 gap-y-2 text-[12px] text-mute">
                <span className="inline-flex items-center gap-1.5"><CheckCircle2 size={14} className="text-ok" /> Private workspace</span>
                <span className="inline-flex items-center gap-1.5"><Lock size={14} className="text-ok" /> Google sign-in</span>
                <span className="inline-flex items-center gap-1.5"><Upload size={14} className="text-ok" /> CSV &amp; PDF reports</span>
              </div>
            </div>

            <div className="rise lg:col-span-7" style={{ '--i': 2 }}>
              <div className="relative overflow-hidden rounded-[28px] border border-line/90 bg-card/75 shadow-lift backdrop-blur-sm">
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      theme === 'dark'
                        ? 'radial-gradient(620px circle at 52% 38%, rgba(214,114,64,0.22), rgba(98,176,139,0.06) 45%, transparent 72%)'
                        : 'radial-gradient(620px circle at 52% 38%, rgba(212,131,79,0.20), rgba(71,122,99,0.07) 48%, transparent 74%)',
                  }}
                />

                <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-line/80 bg-card/85 px-3 py-1 text-[11px] font-medium text-ink2 backdrop-blur-md">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inset-0 rounded-full bg-ok motion-safe:animate-ping" />
                      <span className="relative h-2 w-2 rounded-full bg-ok" />
                    </span>
                    {activeModeMeta.caption}
                  </span>
                  <span className="hidden items-center gap-1 rounded-full border border-line/80 bg-card/85 px-2.5 py-1 text-[11px] font-medium text-mute backdrop-blur-md sm:inline-flex">
                    <Move3d size={13} className="text-accent" /> Drag to rotate
                  </span>
                </div>

                <div className="relative h-[360px] w-full sm:h-[420px]">
                  <HeroScene3D theme={theme} mode={sceneMode} />
                </div>

                <div className="hero-float pointer-events-none absolute bottom-20 left-4 z-10 hidden rounded-2xl border border-line/80 bg-card/90 px-3.5 py-2.5 shadow-card backdrop-blur-md sm:block">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">Net margin</p>
                  <p className="text-[16px] font-bold text-ink">27.8% <span className="text-[11px] font-medium text-okTx">+2.3 pp</span></p>
                </div>
                <div className="hero-float-delayed pointer-events-none absolute bottom-24 right-4 z-10 hidden rounded-2xl border border-line/80 bg-card/90 px-3.5 py-2.5 shadow-card backdrop-blur-md sm:block">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">Orders</p>
                  <p className="text-[16px] font-bold text-ink">1.4K <span className="text-[11px] font-medium text-okTx">+18%</span></p>
                </div>

                <div className="relative z-10 border-t border-line/80 bg-card/85 p-2.5 backdrop-blur-md">
                  <div className="grid grid-cols-3 gap-1.5" role="tablist" aria-label="View mode">
                    {SCENE_MODES.map(({ id, label, icon: Icon }) => {
                      const active = sceneMode === id
                      return (
                        <button
                          key={id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setSceneMode(id)}
                          className={`flex items-center justify-center gap-1.5 rounded-xl px-2 py-2 text-[12px] font-medium transition sm:text-[12.5px] ${
                            active
                              ? 'bg-accent text-white shadow-card'
                              : 'text-ink2 hover:bg-hover hover:text-ink'
                          }`}
                        >
                          <Icon size={14} className="shrink-0" />
                          <span className="truncate">{label}</span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section id="preview" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8">
          <div className="mx-auto mb-10 max-w-xl text-center">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent">Overview</span>
            <h2 className="mt-2 text-[28px] font-bold tracking-[-0.025em] text-ink [text-wrap:balance] sm:text-[34px]">
              Built for daily clarity
            </h2>
            <p className="mt-3 text-[14px] text-ink2">
              Sales, margins, and stock levels stay in sync automatically.
            </p>
          </div>
          <DashboardPreview3D />
        </section>

        <section id="features" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8">
          <div className="mx-auto mb-10 max-w-xl text-center">
            <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent">Features</span>
            <h2 className="mt-2 text-[28px] font-bold tracking-[-0.025em] text-ink [text-wrap:balance] sm:text-[34px]">
              Everything your store needs
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 lg:grid-cols-3">
            {FEATURES.map(({ icon: Icon, title, text, tone }, i) => (
              <div
                key={title}
                style={{ '--i': i }}
                className="rise card-hover rounded-2xl border border-line bg-card p-6 shadow-card"
              >
                <span className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ${tone}`}>
                  <Icon size={20} strokeWidth={1.85} />
                </span>
                <h3 className="mt-4 text-[16px] font-semibold tracking-[-0.01em] text-ink">{title}</h3>
                <p className="mt-2 text-[13.5px] leading-relaxed text-ink2">{text}</p>
              </div>
            ))}
          </div>
        </section>

        <section id="workflow" className="mx-auto max-w-7xl scroll-mt-20 px-5 py-16 sm:px-8">
          <div className="rounded-3xl border border-line bg-card/85 p-8 shadow-card sm:p-12">
            <div className="mb-9 max-w-lg">
              <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-accent">How it works</span>
              <h2 className="mt-2 text-[26px] font-bold tracking-[-0.025em] text-ink sm:text-[32px]">
                Start in three steps
              </h2>
            </div>
            <div className="grid grid-cols-1 gap-8 md:grid-cols-3">
              {STEPS.map((s) => (
                <div key={s.step} className="relative">
                  <span className="text-[36px] font-bold tracking-[-0.04em] text-accent/25">{s.step}</span>
                  <h3 className="mt-1 text-[16px] font-semibold text-ink">{s.title}</h3>
                  <p className="mt-2 text-[13.5px] leading-relaxed text-ink2">{s.text}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        <section className="mx-auto max-w-7xl px-5 pb-20 pt-6 sm:px-8">
          <div className="relative overflow-hidden rounded-3xl border border-accent/25 bg-card p-8 text-center shadow-lift sm:p-14">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -top-24 left-1/2 h-72 w-[560px] -translate-x-1/2 rounded-full opacity-25 blur-3xl"
              style={{ background: 'radial-gradient(circle, rgb(var(--c-accent)), transparent 70%)' }}
            />
            <div className="relative mx-auto max-w-xl">
              <h2 className="text-[28px] font-bold tracking-[-0.025em] text-ink [text-wrap:balance] sm:text-[36px]">
                Ready to simplify your operations?
              </h2>
              <p className="mx-auto mt-3 max-w-md text-[14.5px] text-ink2">
                Sign in with Google to open your dashboard.
              </p>
              <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
                {user ? (
                  <Link
                    to="/dashboard"
                    className="inline-flex items-center gap-2 rounded-xl bg-accent px-6 py-3 text-[14px] font-medium text-white shadow-card transition hover:bg-accent-dark"
                  >
                    Open Dashboard <ArrowRight size={16} />
                  </Link>
                ) : (
                  <GoogleButton
                    variant="hero"
                    next={nextPath}
                    className="px-7 py-3 text-[14px]"
                    onNeedsSetup={() => setShowSetup(true)}
                  />
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-card/60">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-5 py-7 text-[12.5px] text-mute sm:flex-row sm:px-8">
          <div className="flex items-center gap-2.5">
            <Logomark id="footer-logo" className="h-6 w-6 shrink-0" />
            <span className="font-medium text-ink2">{BRAND}</span>
          </div>
          <div className="flex flex-wrap items-center gap-5">
            <a href="#preview" className="hover:text-ink">Overview</a>
            <a href="#features" className="hover:text-ink">Features</a>
            <a href="#workflow" className="hover:text-ink">How it works</a>
            <Link to="/dashboard" className="hover:text-ink">Dashboard</Link>
          </div>
        </div>
      </footer>

      {showSetup && <GoogleSetupModal onClose={() => setShowSetup(false)} />}
    </div>
  )
}
