import { Suspense, useEffect, useState } from 'react'
import { NavLink, Outlet, useLocation } from 'react-router-dom'
import { BarChart3, FileBarChart2, LayoutDashboard, LogOut, Moon, Package, RotateCcw, ShoppingCart, Sun, Users } from 'lucide-react'
import { Button, PageSkeleton } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { useAuth } from './AuthGate.jsx'
import useNow from '../hooks/useNow.js'
import { formatDate, timeAgo } from '../utils/format.js'
import { applyTheme, getSavedTheme } from '../utils/theme.js'

const SW = 1.75

// One place for the product name: the sidebar lockup, the topbar line and the
// logomark label all read it, so a rename cannot leave half the app on the old
// title. index.html's <title> is the other half and has to match.
// The brand stands alone here, so the descriptor under it says what the tool is.
const BRAND = 'Kestrel Ops'
const DESCRIPTOR = 'Operations Dashboard'

// Restrained geometric logomark: brand tile with an abstract signal glyph, no mascots.
function Logomark() {
  return (
    <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" role="img" aria-label={BRAND}>
      <rect width="32" height="32" rx="8" fill="url(#mark-bg)" />
      <path d="M9 21.5V14M16 21.5V9.5M23 21.5v-4.5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.92" />
      <defs>
        <linearGradient id="mark-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#D4834F" />
          <stop offset="1" stopColor="#91421F" />
        </linearGradient>
      </defs>
    </svg>
  )
}

const GROUPS = [
  {
    title: 'Dashboards',
    items: [
      { to: '/', label: 'Overview', icon: LayoutDashboard },
      { to: '/analytics', label: 'Analytics', icon: BarChart3 },
    ],
  },
  {
    title: 'Operations',
    items: [
      { to: '/products', label: 'Products', icon: Package },
      { to: '/vendors', label: 'Vendors', icon: Users },
      { to: '/orders', label: 'Orders', icon: ShoppingCart },
    ],
  },
  { title: 'Insights', items: [{ to: '/reports', label: 'Reports', icon: FileBarChart2 }] },
]
const TITLES = {
  '/': 'Executive Overview',
  '/analytics': 'Inventory & Analytics',
  '/products': 'Products',
  '/vendors': 'Vendors',
  '/orders': 'Orders',
  '/reports': 'Reports',
}

function Sidebar() {
  return (
    <aside className="sticky top-0 z-20 flex h-screen w-14 shrink-0 flex-col border-r border-line bg-card md:w-60">
      <div className="flex items-center gap-2.5 px-3 py-5 md:px-5">
        <Logomark />
        <span className="hidden leading-tight md:inline">
          <span className="block text-[14px] font-semibold tracking-[-0.01em] text-ink">{BRAND}</span>
          <span className="block text-[11px] text-mute">{DESCRIPTOR}</span>
        </span>
      </div>
      <nav aria-label="Main navigation" className="flex-1 py-1">
        {GROUPS.map((group, i) => (
          <div key={group.title} className={i > 0 ? 'mt-4' : ''}>
            <p className="mb-1 hidden px-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-mute md:block">{group.title}</p>
            {group.items.map(({ to, label, icon: Icon }) => (
              // labels are hidden below md, so every icon-only link needs an explicit name
              <NavLink
                key={to}
                to={to}
                end={to === '/'}
                aria-label={label}
                title={label}
                className={({ isActive }) =>
                  `group relative mx-2 flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-all duration-200 ease-out ${isActive ? 'bg-accent-soft font-medium text-accent' : 'text-ink2 hover:bg-hover hover:text-ink'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    {/* active rail grows in rather than appearing instantly */}
                    <span
                      className={`absolute -left-2 top-2 bottom-2 w-[3px] origin-center rounded-r bg-accent transition-transform duration-300 ease-out ${isActive ? 'scale-y-100' : 'scale-y-0'
                        }`}
                    />
                    <Icon size={18} strokeWidth={SW} className={`shrink-0 transition-colors duration-200 ${isActive ? 'text-accent' : 'text-mute group-hover:text-ink'}`} />
                    <span className="hidden md:inline">{label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
    </aside>
  )
}

function TopBar() {
  const { pathname } = useLocation()
  const { resetData, changedAt, saveStatus, retrySave } = useData()
  const { user, logout } = useAuth()
  const [theme, setTheme] = useState(getSavedTheme)
  // its own one-second clock so the header ticks without re-rendering the app tree
  const clock = useNow(1000)
  // Reset throws away every edit, so it needs a deliberate confirmation click.
  const confirmReset = () => {
    if (window.confirm('Clear all data? Every product, vendor and order you have added will be permanently removed.')) resetData()
  }
  const toggleTheme = () => setTheme((prev) => applyTheme(prev === 'dark' ? 'light' : 'dark'))
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-card/85 px-6 backdrop-blur-md">
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{TITLES[pathname] ?? 'Dashboard'}</h2>
        <p className="hidden text-[11px] text-mute sm:block">{BRAND} · operations console</p>
      </div>
      <div className="flex items-center gap-3">
        <span className="hidden items-center gap-2 lg:inline-flex">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-subtle px-2.5 py-1 text-[11px] font-medium text-ink2 ring-1 ring-line">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inset-0 rounded-full bg-ok motion-safe:animate-ping" />
              <span className="relative h-1.5 w-1.5 rounded-full bg-ok" />
            </span>
            Live
          </span>
          <span className="tabular-nums text-[11px] text-mute" role="timer">
            {formatDate(clock, 'HH:mm:ss')}
          </span>
          <span className="text-[11px] text-mute">updated {timeAgo(changedAt, clock.getTime())}</span>
        </span>
        {saveStatus === 'error' && (
          <button
            type="button"
            onClick={retrySave}
            className="rounded-full bg-badBg px-2.5 py-1 text-[11px] font-medium text-badTx ring-1 ring-bad/25 hover:bg-bad/15"
          >
            Save failed · Retry
          </button>
        )}
        <Button
          variant="outline"
          onClick={toggleTheme}
          aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          title={theme === 'dark' ? 'Light mode' : 'Espresso dark mode'}
          className="px-2.5"
        >
          {theme === 'dark' ? <Sun size={15} strokeWidth={SW} /> : <Moon size={15} strokeWidth={SW} />}
        </Button>
        <Button variant="outline" onClick={confirmReset}>
          <RotateCcw size={15} strokeWidth={SW} />Clear all data
        </Button>
        <Button variant="outline" onClick={logout} title={`Signed in as ${user}`}>
          <LogOut size={15} strokeWidth={SW} />Sign out
        </Button>
      </div>
    </header>
  )
}

function Toast() {
  const { toast } = useData()
  if (!toast) return null
  return (
    <div
      key={toast.id}
      role="status"
      className="anim-toast no-print fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl bg-ink px-4 py-3 text-sm text-card shadow-toast ring-1 ring-line/30"
    >
      <span>{toast.message}</span>
      {toast.action && (
        <Button
          variant="outline"
          className="border-card/25 bg-card/10 text-card hover:border-card/40 hover:bg-card/20 hover:text-card"
          onClick={toast.action.onClick}
        >
          {toast.action.label}
        </Button>
      )}
    </div>
  )
}


// 3D depth for every card: one delegated listener tilts the hovered .card-shell toward the
// pointer and moves a light glare across it. Wide cards (charts, tables) tilt less so they
// stay readable; touch, print and reduced-motion users get the flat cards.
function useCardTilt() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    let active = null
    const reset = (el) => { if (!el) return; el.classList.remove('is-tilting'); el.style.transform = ''; el.style.setProperty('--glare', '0') }
    const onMove = (e) => {
      const el = e.target instanceof Element ? e.target.closest('.card-shell') : null
      if (el !== active) { reset(active); active = el }
      if (!el) return
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height
      const max = r.width > 900 || r.height > 520 ? 1.2 : r.width > 520 ? 2.6 : 6
      el.classList.add('is-tilting')
      el.style.transform = `perspective(1100px) rotateY(${(x - 0.5) * max * 2}deg) rotateX(${(0.5 - y) * max * 2}deg) translateZ(0)`
      el.style.setProperty('--gx', `${x * 100}%`); el.style.setProperty('--gy', `${y * 100}%`); el.style.setProperty('--glare', '1')
    }
    const onLeave = () => { reset(active); active = null }
    document.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    return () => { document.removeEventListener('pointermove', onMove); document.removeEventListener('pointerleave', onLeave); reset(active) }
  }, [])
}

export default function Layout() {
  const { pathname } = useLocation()
  const { hydrated } = useData()
  useCardTilt()
  return (
    <div className="flex min-h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-accent focus:px-3 focus:py-2 focus:text-white"
      >
        Skip to content
      </a>
      <Sidebar />
      <div className="app-shell flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 p-6">
          {!hydrated ? (
            <PageSkeleton />
          ) : (
            <Suspense fallback={<PageSkeleton />}>
              {/* key on the pathname replays the entrance animation on every route change */}
              <div key={pathname} className="page-in">
                <Outlet />
              </div>
            </Suspense>
          )}
        </main>
      </div>
      <Toast />
    </div>
  )
}
