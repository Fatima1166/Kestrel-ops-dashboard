import { useEffect, useRef, useState } from 'react'
import { Card } from './ui.jsx'
import { formatKpiCount } from '../utils/format.js'

const SW = 1.75

function AnimatedNumber({ value, format }) {
  const [shown, setShown] = useState(0)
  const from = useRef(0)

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      from.current = value
      setShown(value)
      return undefined
    }
    const start = from.current
    const t0 = performance.now()
    let raf
    const tick = (t) => {
      const p = Math.min((t - t0) / 550, 1)
      const v = start + (value - start) * (1 - (1 - p) ** 3)
      from.current = v
      setShown(v)
      if (p < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value])

  return format(shown)
}

/**
 * Reusable 4-card KPI strip for Orders, Products, and Vendors pages.
 * Defaults to Instagram-style compact K/M/B numbers with exact values on hover.
 */
export default function PageKPICards({ items }) {
  return (
    <div className="mb-5 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {items.map(({ label, value, format, hint, icon: Icon, color, badge, badgeTone = 'neutral', onClick, active, title }, i) => {
        const isNum = typeof value === 'number' && Number.isFinite(value)
        const fmt = format ?? formatKpiCount
        const pillCls =
          badgeTone === 'ok'
            ? 'bg-okBg text-okTx'
            : badgeTone === 'warn'
              ? 'bg-warnBg text-warnTx'
              : badgeTone === 'bad'
                ? 'bg-badBg text-badTx'
                : 'bg-subtle text-ink2'

        const cardBody = (
          <Card
            hover
            className={`rise flex h-full flex-col p-5 ${active ? 'ring-2 ring-accent/70 border-accent' : ''}`}
            style={{ '--i': i + 1 }}
          >
            <div className="flex min-h-[30px] items-start justify-between gap-3">
              <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</p>
              <span
                className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform duration-300 group-hover:scale-105"
                style={{ background: `${color}18`, color }}
              >
                <Icon size={16} strokeWidth={SW} />
              </span>
            </div>

            <p
              className={`mt-3 font-semibold leading-none tracking-[-0.025em] text-ink ${
                isNum ? 'text-[26px] tabular-nums' : 'truncate text-[21px]'
              }`}
              title={!isNum ? String(value) : undefined}
            >
              {isNum ? <AnimatedNumber value={value} format={fmt} /> : value}
            </p>

            <div className="mt-auto flex min-h-[22px] items-center justify-between gap-2 pt-3">
              <p className="truncate text-[11.5px] text-mute">{hint}</p>
              {badge && (
                <span className={`shrink-0 rounded-full px-2 py-[2px] text-[10.5px] font-semibold ${pillCls}`}>
                  {badge}
                </span>
              )}
            </div>
          </Card>
        )

        if (onClick) {
          return (
            <button
              key={label}
              type="button"
              onClick={onClick}
              title={title}
              aria-pressed={active}
              className="group block h-full w-full rounded-xl text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
            >
              {cardBody}
            </button>
          )
        }

        return (
          <div key={label} className="group h-full" title={title}>
            {cardBody}
          </div>
        )
      })}
    </div>
  )
}
