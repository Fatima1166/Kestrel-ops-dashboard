import { useEffect, useRef, useState } from 'react'
import { Eye, EyeOff, Loader2, Lock, User } from 'lucide-react'

// Software 3D: perspective-projected terracotta towers (the logomark's bars, grown into a city of
// data). Drawn on a canvas sized to devicePixelRatio (up to 3x) so edges stay razor sharp on 4K.
const FACES = [[2, 3, 7, 6, 0, 1, 0], [0, 1, 3, 2, 0, 0, -1], [4, 5, 7, 6, 0, 0, 1], [0, 2, 6, 4, -1, 0, 0], [1, 3, 7, 5, 1, 0, 0]]
const BASE = [184, 92, 45], N = 7

function Scene() {
  const ref = useRef(null)
  useEffect(() => {
    const c = ref.current, ctx = c.getContext('2d')
    const dark = document.documentElement.dataset.theme === 'dark'
    const BG = dark ? [23, 18, 15] : [248, 244, 238]
    const gradTop = dark ? '#241B16' : '#FFFDF9'
    const gradEdge = dark ? '#140F0C' : '#EADFD2'
    const strokeRGB = dark ? '245,238,228' : '255,253,249'
    let w, h, dpr, raf, mx = 0, my = 0, sx = 0, sy = 0
    const resize = () => { dpr = Math.min(window.devicePixelRatio || 1, 3); w = c.clientWidth; h = c.clientHeight; c.width = w * dpr; c.height = h * dpr }
    const move = (e) => { mx = e.clientX / window.innerWidth - 0.5; my = e.clientY / window.innerHeight - 0.5 }
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const L = [-0.4, 0.8, -0.5], ll = Math.hypot(...L)
    const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t))
    const frame = (ms) => {
      const t = still ? 2 : ms / 1000
      sx += (mx - sx) * 0.05; sy += (my - sy) * 0.05
      const yaw = t * 0.08 + sx * 0.5, pitch = 0.62 + sy * 0.18, D = 17, f = Math.max(w, h * 1.4) * 0.95
      const cy = Math.cos(yaw), sY = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch)
      const rot = (x, y, z) => { const X = x * cy + z * sY, Z0 = -x * sY + z * cy; return [X, y * cp + Z0 * sp, -y * sp + Z0 * cp + D] }
      const proj = ([X, Y, Z]) => [w / 2 + (X * f) / Z, h * 0.58 - (Y * f) / Z]
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
      const g = ctx.createRadialGradient(w / 2, h * 0.35, 0, w / 2, h * 0.5, Math.max(w, h) * 0.8)
      g.addColorStop(0, gradTop); g.addColorStop(1, gradEdge)
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h)
      const cells = []
      for (let i = -N; i <= N; i++) for (let j = -N; j <= N; j++) {
        const x = i * 1.15, z = j * 1.15, fall = Math.exp(-(i * i + j * j) / 30)
        const hh = 0.35 + 2.6 * fall * (0.5 + 0.5 * Math.sin(t * 0.9 + i * 0.6 + j * 0.42)) + 0.25 * Math.abs(Math.sin(i * 12.9 + j * 78.2))
        cells.push({ x, z, hh, d: rot(x, 0, z)[2] })
      }
      cells.sort((a, b) => b.d - a.d)
      for (const { x, z, hh, d } of cells) {
        const P = []
        for (let k = 0; k < 8; k++) P.push(rot(x + (k & 1) * 0.85, hh * ((k >> 1) & 1), z + (k >> 2) * 0.85))
        const fog = Math.min(1, Math.max(0, (d - 9) / 14))
        for (const [a, b, c2, e, nx, ny, nz] of FACES) {
          const q = [P[a], P[b], P[c2], P[e]]
          const n = [nx * cy + nz * sY, ny * cp + (-nx * sY + nz * cy) * sp, -ny * sp + (-nx * sY + nz * cy) * cp]
          const m = q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4, s[2] + p[2] / 4], [0, 0, 0])
          if (n[0] * m[0] + n[1] * m[1] + n[2] * m[2] >= 0) continue // back face
          const shade = 0.62 + 0.5 * Math.max(0, (nx * L[0] + ny * L[1] + nz * L[2]) / ll)
          const col = mix(BASE.map((v) => Math.min(255, v * shade + (ny > 0 ? 28 : 0))), BG, fog * 0.85)
          ctx.beginPath()
          q.map(proj).forEach(([px, py], i) => (i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)))
          ctx.closePath()
          ctx.fillStyle = `rgb(${col})`; ctx.fill()
          ctx.strokeStyle = `rgba(${strokeRGB},${(dark ? 0.16 : 0.35) * (1 - fog)})`; ctx.lineWidth = 0.8; ctx.stroke()
        }
      }
      if (!still) raf = requestAnimationFrame(frame)
    }
    resize(); raf = requestAnimationFrame(frame)
    window.addEventListener('resize', resize); window.addEventListener('pointermove', move)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', resize); window.removeEventListener('pointermove', move) }
  }, [])
  return <canvas ref={ref} aria-hidden="true" className="absolute inset-0 h-full w-full" />
}

export default function Login({ onLogin }) {
  const [u, setU] = useState('')
  const [p, setP] = useState('')
  const [show, setShow] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const card = useRef(null)

  const tilt = (e) => {
    const r = card.current.getBoundingClientRect()
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5
    card.current.style.transform = `perspective(1100px) rotateY(${x * 9}deg) rotateX(${-y * 9}deg)`
  }
  const flat = () => { card.current.style.transform = 'perspective(1100px) rotateY(0) rotateX(0)' }
  const submit = async (e) => {
    e.preventDefault()
    setBusy(true); setErr('')
    const msg = await onLogin(u.trim(), p)
    if (msg) { setErr(msg); setBusy(false) }
  }
  const field = 'peer w-full rounded-xl border border-line bg-card/90 py-3 pl-11 pr-11 text-[14px] text-ink outline-none transition focus:border-accent focus:shadow-focus'

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-app p-6">
      <style>{'@keyframes lg-rise{from{opacity:0;translate:0 24px}to{opacity:1;translate:0 0}}@keyframes lg-shake{20%,60%{translate:-6px 0}40%,80%{translate:6px 0}}'}</style>
      <Scene />
      <div onPointerMove={tilt} onPointerLeave={flat} style={{ animation: 'lg-rise .8s cubic-bezier(.16,1,.3,1) both' }} className="relative w-full max-w-[400px]">
        <div ref={card} style={{ transition: 'transform .25s ease-out', transformStyle: 'preserve-3d' }}
          className="rounded-3xl border border-line/80 bg-card/85 p-8 shadow-lift backdrop-blur-xl">
          <div className="mb-7 flex items-center gap-3" style={{ transform: 'translateZ(30px)' }}>
            <svg viewBox="0 0 32 32" className="h-11 w-11" role="img" aria-label="Kestrel Ops">
              <rect width="32" height="32" rx="8" fill="url(#lg-bg)" />
              <path d="M9 21.5V14M16 21.5V9.5M23 21.5v-4.5" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" opacity="0.92" />
              <defs><linearGradient id="lg-bg" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse"><stop stopColor="#D4834F" /><stop offset="1" stopColor="#91421F" /></linearGradient></defs>
            </svg>
            <div className="leading-tight">
              <p className="text-[18px] font-semibold tracking-[-0.01em] text-ink">Kestrel Ops</p>
              <p className="text-[12px] text-mute">Operations Dashboard</p>
            </div>
          </div>
          <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink" style={{ transform: 'translateZ(20px)' }}>Welcome back</h1>
          <p className="mb-6 mt-1 text-[13px] text-ink2">Sign in to open your operations console.</p>
          <form onSubmit={submit} className="space-y-3.5" style={{ transform: 'translateZ(24px)', animation: err ? 'lg-shake .4s' : undefined }} key={err}>
            <label className="relative block">
              <span className="sr-only">Username</span>
              <User size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute peer-focus:text-accent" />
              <input className={field} value={u} onChange={(e) => setU(e.target.value)} placeholder="Username" autoComplete="username" autoFocus required />
            </label>
            <label className="relative block">
              <span className="sr-only">Password</span>
              <Lock size={17} className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-mute" />
              <input className={field} type={show ? 'text' : 'password'} value={p} onChange={(e) => setP(e.target.value)} placeholder="Password" autoComplete="current-password" required />
              <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-3 top-1/2 -translate-y-1/2 rounded-md p-1 text-mute hover:text-ink">
                {show ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </label>
            {err && <p role="alert" className="rounded-lg bg-badBg px-3 py-2 text-[12.5px] text-badTx">{err}</p>}
            <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl bg-accent py-3 text-[14px] font-medium text-white shadow-card transition hover:bg-accent-dark active:scale-[.99] disabled:opacity-70">
              {busy && <Loader2 size={16} className="animate-spin" />}{busy ? 'Signing in…' : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  )
}
