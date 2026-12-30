import { Suspense, useEffect, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  BarChart3,
  Check,
  FileBarChart2,
  Home,
  LayoutDashboard,
  LogOut,
  Moon,
  Package,
  RotateCcw,
  ShoppingCart,
  Sun,
  Users,
} from 'lucide-react'
import { Button, PageSkeleton } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { useAuth } from './AuthGate.jsx'
import { BRAND, DESCRIPTOR, Logomark } from './BrandMark.jsx'
import useNow from '../hooks/useNow.js'
import { formatDate, timeAgo } from '../utils/format.js'
import { applyTheme, getSavedTheme } from '../utils/theme.js'

const SW = 1.75

const GROUPS = [
  {
    title: 'Dashboards',
    items: [
      { to: '/dashboard', label: 'Overview', icon: LayoutDashboard },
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
  '/dashboard': 'Executive Overview',
  '/analytics': 'Inventory & Analytics',
  '/products': 'Products',
  '/vendors': 'Vendors',
  '/orders': 'Orders',
  '/reports': 'Reports',
}

function Sidebar() {
  return (
    <aside className="sticky top-0 z-20 flex h-screen w-14 shrink-0 flex-col border-r border-line bg-card md:w-60">
      <Link
        to="/"
        title="Back to Home page"
        className="flex items-center gap-2.5 px-3 py-5 transition-opacity hover:opacity-85 md:px-5"
      >
        <Logomark id="mark-bg" />
        <span className="hidden leading-tight md:inline">
          <span className="block text-[14px] font-semibold tracking-[-0.01em] text-ink">{BRAND}</span>
          <span className="block text-[11px] text-mute">{DESCRIPTOR}</span>
        </span>
      </Link>
      <nav aria-label="Main navigation" className="flex-1 py-1">
        {GROUPS.map((group, i) => (
          <div key={group.title} className={i > 0 ? 'mt-4' : ''}>
            <p className="mb-1 hidden px-5 text-[10px] font-semibold uppercase tracking-[0.12em] text-mute md:block">{group.title}</p>
            {group.items.map(({ to, label, icon: Icon }) => (
              <NavLink
                key={to}
                to={to}
                aria-label={label}
                title={label}
                className={({ isActive }) =>
                  `group relative mx-2 flex h-10 items-center gap-3 rounded-lg px-3 text-[13px] transition-all duration-200 ease-out ${isActive ? 'bg-accent-soft font-medium text-accent' : 'text-ink2 hover:bg-hover hover:text-ink'}`
                }
              >
                {({ isActive }) => (
                  <>
                    <span
                      className={`absolute -left-2 top-2 bottom-2 w-[3px] origin-center rounded-r bg-accent transition-transform duration-300 ease-out ${isActive ? 'scale-y-100' : 'scale-y-0'}`}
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
      <div className="border-t border-line p-2">
        <Link
          to="/"
          aria-label="Home"
          title="Home"
          className="flex h-9 items-center gap-3 rounded-lg px-3 text-[12.5px] font-medium text-ink2 transition-colors hover:bg-hover hover:text-ink"
        >
          <Home size={17} strokeWidth={SW} className="shrink-0 text-mute" />
          <span className="hidden md:inline">Home</span>
        </Link>
      </div>
    </aside>
  )
}

function Avatar({ user, size = 'h-7 w-7 text-[11px]' }) {
  const [imgErr, setImgErr] = useState(false)
  const label = user?.displayName || user?.username || 'U'
  const initials = label
    .split(/\s+/)
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  if (user?.avatarUrl && !imgErr) {
    return (
      <img
        src={user.avatarUrl}
        alt={label}
        referrerPolicy="no-referrer"
        onError={() => setImgErr(true)}
        className={`${size} shrink-0 rounded-full object-cover ring-1 ring-line`}
      />
    )
  }
  return (
    <span className={`${size} grid shrink-0 place-items-center rounded-full bg-accent-soft font-semibold text-accent ring-1 ring-accent/20`}>
      {initials}
    </span>
  )
}

function AccountMenu({ user, onLogout }) {
  const { updateProfile } = useAuth()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState(user?.displayName || '')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const wrapRef = useRef(null)

  useEffect(() => {
    setName(user?.displayName || '')
  }, [user?.displayName])

  useEffect(() => {
    if (!open) return undefined
    const onClick = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false)
        setEditing(false)
        setError('')
      }
    }
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        setEditing(false)
      }
    }
    document.addEventListener('mousedown', onClick)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', onClick)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  const saveName = async (e) => {
    e.preventDefault()
    setSaving(true)
    setError('')
    const msg = await updateProfile({ displayName: name.trim() })
    setSaving(false)
    if (msg) setError(msg)
    else setEditing(false)
  }

  const providerLabel = user?.provider === 'google' ? 'Google account' : 'Workspace account'

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        className="inline-flex items-center gap-2 rounded-full border border-line bg-card py-1 pl-1 pr-3 text-[12.5px] font-medium text-ink transition hover:border-strong hover:bg-hover"
      >
        <Avatar user={user} />
        <span className="hidden max-w-[120px] truncate sm:inline">{user?.displayName || user?.username}</span>
      </button>

      {open && (
        <div
          role="menu"
          className="anim-toast absolute right-0 top-11 z-50 w-72 overflow-hidden rounded-2xl border border-line bg-card shadow-lift"
        >
          <div className="border-b border-line bg-subtle/50 p-4">
            <div className="flex items-center gap-3">
              <Avatar user={user} size="h-10 w-10 text-[13px]" />
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-semibold text-ink">{user?.displayName || user?.username}</p>
                <p className="truncate text-[11.5px] text-mute">{user?.email || `@${user?.username}`}</p>
              </div>
            </div>
            <span className="mt-3 inline-flex items-center rounded-full bg-card px-2 py-0.5 text-[10.5px] font-medium text-ink2 ring-1 ring-line">
              {providerLabel}
            </span>
          </div>

          <div className="p-2">
            {editing ? (
              <form onSubmit={saveName} className="space-y-2 p-2">
                <label className="block text-[11px] font-medium text-ink2">Display name</label>
                <input
                  className="w-full rounded-lg border border-line bg-card px-2.5 py-1.5 text-[13px] text-ink outline-none focus:border-accent focus:ring-2 focus:ring-accent/15"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  maxLength={60}
                  autoFocus
                  required
                />
                {error && <p className="text-[11px] text-bad">{error}</p>}
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => { setEditing(false); setError('') }} className="rounded-md px-2.5 py-1 text-[12px] text-ink2 hover:bg-hover">
                    Cancel
                  </button>
                  <button disabled={saving} type="submit" className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[12px] font-medium text-white hover:bg-accent-dark disabled:opacity-60">
                    <Check size={12} /> Save
                  </button>
                </div>
              </form>
            ) : (
              <button
                type="button"
                role="menuitem"
                onClick={() => setEditing(true)}
                className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-ink2 hover:bg-hover hover:text-ink"
              >
                Edit display name
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={() => { setOpen(false); navigate('/') }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-ink2 hover:bg-hover hover:text-ink"
            >
              <Home size={15} className="text-mute" /> Home
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={async () => {
                setOpen(false)
                await onLogout()
                navigate('/', { replace: true })
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-[13px] text-badTx hover:bg-badBg"
            >
              <LogOut size={15} /> Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function TopBar() {
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { resetData, changedAt, saveStatus, retrySave } = useData()
  const { user, logout } = useAuth()
  const [theme, setTheme] = useState(getSavedTheme)
  const clock = useNow(1000)

  const confirmReset = () => {
    if (window.confirm('Clear all data in YOUR workspace? Every product, vendor and order you have added will be permanently removed.')) resetData()
  }
  const handleSignOut = async () => {
    await logout()
    navigate('/', { replace: true })
  }
  const toggleTheme = () => setTheme((prev) => applyTheme(prev === 'dark' ? 'light' : 'dark'))

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-card/85 px-6 backdrop-blur-md">
      <div className="min-w-0">
        <h2 className="truncate text-[15px] font-semibold tracking-[-0.01em] text-ink">{TITLES[pathname] ?? 'Dashboard'}</h2>
        <p className="hidden text-[11px] text-mute sm:block">{BRAND}</p>
      </div>
      <div className="flex items-center gap-2.5">
        <span className="hidden items-center gap-2 xl:inline-flex">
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
        <Button variant="outline" onClick={confirmReset} className="hidden sm:inline-flex">
          <RotateCcw size={15} strokeWidth={SW} />Clear all data
        </Button>
        <Button variant="outline" onClick={handleSignOut} title={`Signed in as ${user?.displayName || user?.username}`}>
          <LogOut size={15} strokeWidth={SW} />
          <span className="hidden sm:inline">Sign out</span>
        </Button>
        <AccountMenu user={user} onLogout={logout} />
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

function useCardTilt() {
  useEffect(() => {
    if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return undefined
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined
    let active = null
    const reset = (el) => {
      if (!el) return
      el.classList.remove('is-tilting')
      el.style.transform = ''
      el.style.setProperty('--glare', '0')
    }
    const onMove = (e) => {
      const el = e.target instanceof Element ? e.target.closest('.card-shell') : null
      if (el !== active) { reset(active); active = el }
      if (!el) return
      const r = el.getBoundingClientRect()
      const x = (e.clientX - r.left) / r.width
      const y = (e.clientY - r.top) / r.height
      const max = r.width > 900 || r.height > 520 ? 1.2 : r.width > 520 ? 2.6 : 6
      el.classList.add('is-tilting')
      el.style.transform = `perspective(1100px) rotateY(${(x - 0.5) * max * 2}deg) rotateX(${(0.5 - y) * max * 2}deg) translateZ(0)`
      el.style.setProperty('--gx', `${x * 100}%`)
      el.style.setProperty('--gy', `${y * 100}%`)
      el.style.setProperty('--glare', '1')
    }
    const onLeave = () => { reset(active); active = null }
    document.addEventListener('pointermove', onMove, { passive: true })
    document.addEventListener('pointerleave', onLeave)
    return () => {
      document.removeEventListener('pointermove', onMove)
      document.removeEventListener('pointerleave', onLeave)
      reset(active)
    }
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
