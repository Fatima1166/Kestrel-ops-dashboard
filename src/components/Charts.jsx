import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Sector, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { AlertTriangle, ArrowDownRight, ArrowUpRight, Boxes, CalendarDays, Clock, Layers, Minus, RotateCcw, ShoppingCart, TrendingUp, Wallet } from 'lucide-react'
import { Badge, Card, EmptyState } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { getPareto, getProductAnalytics, getOrderStatus, getProfitByProduct, getReturnRateByProduct, getSalesByVendor, getTopProducts } from '../utils/chartData.js'
import { pctChange } from '../utils/metrics.js'
import { formatCompact, formatCurrency, formatDate, formatKpiCount, formatKpiCurrency, formatPercent, truncate } from '../utils/format.js'

const cx = (...c) => c.filter(Boolean).join(' ')
const SW = 1.75

// One restrained hue per idea: terracotta for revenue, sage for profit,
// amber for the unbilled pipeline, warm taupe for cost, red for write-offs.
export const C = {
  sales: '#B85C2D',
  profit: '#477A63',
  cost: '#988575',
  pipeline: '#B9752F',
  loss: '#C94F45',
  grid: 'var(--grid)',
  axis: 'var(--axis)',
  track: 'var(--track)',
  ink2: 'var(--ink-2)',
  card: 'var(--card)',
}
export const PALETTE = ['#B85C2D', '#477A63', '#D18A3D', '#7F6959', '#C47762', '#988575', '#C94F45', '#526B5C']

export const AXIS = { tick: { fontSize: 11, fill: C.axis }, tickLine: false, axisLine: false, tickMargin: 10 }

export function useMotion() {
  const [off, setOff] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  useEffect(() => {
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const sync = () => setOff(mq.matches)
    mq.addEventListener('change', sync)
    return () => mq.removeEventListener('change', sync)
  }, [])
  return off
}

function AnimatedValue({ value, format }) {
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
      const p = Math.min((t - t0) / 600, 1)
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

function ChartPill({ tone = 'neutral', dot, children }) {
  const styles = {
    neutral: 'bg-subtle text-ink2 ring-line',
    ok: 'bg-okBg text-okTx ring-ok/20',
    warn: 'bg-warnBg text-warnTx ring-warn/20',
    bad: 'bg-badBg text-badTx ring-bad/20',
  }
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-[3px] text-[11px] font-medium ring-1 ring-inset', styles[tone])}>
      {dot && <span className="h-1.5 w-1.5 rounded-full" style={{ background: dot }} />}
      {children}
    </span>
  )
}

// Crisp card instead of the default boxed tooltip: colour dot, label, right-aligned value.
export function ChartTooltip({ active, payload, label, money = true, dateLabel = true }) {
  if (!active || !payload?.length) return null
  const heading = label !== undefined && label !== '' ? (dateLabel ? formatDate(label) : String(label)) : null
  return (
    <div className="rounded-lg border border-line bg-card/95 px-3 py-2.5 shadow-toast backdrop-blur-sm">
      {heading && (
        <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">{heading}</p>
      )}
      <ul className="space-y-1">
        {payload.map((p) => (
          <li key={`${p.dataKey ?? ''}-${p.name}`} className="flex items-center gap-3 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.color ?? p.payload?.fill ?? C.axis }} />
            <span className="min-w-0 flex-1 truncate text-ink2">{p.name}</span>
            <span className="font-semibold text-ink">
              {money ? formatCurrency(p.value) : Number(p.value).toLocaleString('en-US')}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

function Sparkline({ values, color }) {
  const id = useId().replace(/:/g, '')
  const w = 140
  const h = 26
  if (values.length < 2) return null
  const max = Math.max(...values)
  const min = Math.min(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [
    (i / (values.length - 1)) * (w - 2) + 1,
    h - 3 - ((v - min) / span) * (h - 6),
  ])
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="mt-3 h-7 w-full" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path className="spark-fill" d={`${line} L${w - 1} ${h} L1 ${h} Z`} fill={`url(#sp-${id})`} />
      <path
        className="spark-line"
        pathLength="1"
        d={line}
        fill="none"
        stroke={color}
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  )
}

export function Delta({ delta, good }) {
  if (delta === null) return <span className="text-[11px] text-mute">No prior period</span>
  const flat = Math.abs(delta) < 0.05
  const Icon = flat ? Minus : delta > 0 ? ArrowUpRight : ArrowDownRight
  return (
    <span
      className={cx(
        'inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold',
        good ? 'bg-okBg text-okTx' : 'bg-badBg text-badTx'
      )}
    >
      <Icon size={12} strokeWidth={2.25} />
      {flat ? 'Flat' : `${Math.abs(delta).toFixed(1)}%`}
      <span className="font-normal text-mute">vs prev</span>
    </span>
  )
}

const orderSplit = (c) =>
  [`${c.delivered} delivered`, `${c.pending} pending`, c.returned ? `${c.returned} returned` : null].filter(Boolean).join(' / ')

export function LiveRangeBar() {
  const { metrics, range, now, dayPct } = useData()
  const { today, rangeLabel } = metrics
  return (
    <div className="mb-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-mute">
        <span className="relative flex h-1.5 w-1.5 shrink-0">
          <span className="absolute inset-0 rounded-full bg-ok motion-safe:animate-ping" />
          <span className="relative h-1.5 w-1.5 rounded-full bg-ok" />
        </span>
        <span className="font-semibold tracking-[0.02em] text-ink2">Live</span>
        <span>as of {formatDate(now, 'HH:mm:ss')}</span>
        <span className="h-3 w-px bg-line" />
        <CalendarDays size={13} strokeWidth={SW} />
        <span className="font-medium text-ink2">{rangeLabel}</span>
        <span>vs previous {range} days</span>
      </p>
      <p className="flex items-center gap-2 text-xs text-mute">
        <span>
          Today <span className="font-semibold text-ink">{formatKpiCount(today.count)}</span> orders ·{' '}
          <span className="font-semibold text-ink" title={formatCurrency(today.sales)}>{formatKpiCurrency(today.sales)}</span>
        </span>
        <span
          className="hidden h-1 w-24 overflow-hidden rounded-full bg-line sm:block"
          role="img"
          aria-label={`${Math.round(dayPct)} percent of the day elapsed`}
        >
          <span className="block h-full rounded-full bg-accent transition-[width] duration-700 ease-out" style={{ width: `${dayPct}%` }} />
        </span>
        <span className="tabular-nums">{Math.round(dayPct)}%</span>
      </p>
    </div>
  )
}

export function KPICards() {
  const { metrics } = useData()
  const { cur, prev, trend } = metrics
  const cards = [
    { label: 'Total Sales', hint: 'delivered revenue', fmt: formatKpiCurrency, exact: formatCurrency, now: cur.sales, was: prev.sales, spark: 'sales', color: C.sales, icon: TrendingUp, to: '/orders?status=delivered' },
    { label: 'Net Profit', hint: 'after returns', fmt: formatKpiCurrency, exact: formatCurrency, now: cur.netProfit, was: prev.netProfit, spark: 'profit', color: C.profit, icon: Wallet, to: '/orders' },
    { label: 'Pending Pipeline', hint: 'awaiting shipment', fmt: formatKpiCurrency, exact: formatCurrency, now: cur.pipeline, was: prev.pipeline, spark: 'pipeline', color: C.pipeline, icon: Clock, to: '/orders?status=pending' },
    { label: 'Total Loss', hint: 'returns & shortfall', fmt: formatKpiCurrency, exact: formatCurrency, now: cur.loss, was: prev.loss, spark: 'loss', color: C.loss, icon: ArrowDownRight, inverse: true, to: '/orders?status=returned' },
    { label: 'Orders', hint: orderSplit(cur), fmt: formatKpiCount, exact: (n) => Math.round(n).toLocaleString('en-US'), now: cur.count, was: prev.count, spark: 'count', color: C.sales, icon: ShoppingCart, to: '/orders' },
  ]
  return (
    <div>
      <LiveRangeBar />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {cards.map(({ label, hint, fmt, exact, now: value, was, spark, color, icon: Icon, inverse, to }, i) => {
          const delta = pctChange(value, was)
          const good = delta === null ? true : inverse ? delta <= 0 : delta >= 0
          return (
            <Link key={label} to={to} className="group block h-full rounded-xl focus:outline-none" title={`${label}: ${exact(value)}`}>
              <Card hover className="rise flex h-full flex-col p-5 group-focus-visible:ring-2 group-focus-visible:ring-accent" style={{ '--i': i + 1 }}>
                <div className="flex min-h-[32px] items-start justify-between gap-3">
                  <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</p>
                  <span
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform duration-300 group-hover:scale-105"
                    style={{ background: `${color}18`, color }}
                  >
                    <Icon size={16} strokeWidth={SW} />
                  </span>
                </div>
                <p className="mt-3 text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">
                  <AnimatedValue value={value} format={fmt} />
                </p>
                <div className="mt-auto pt-2.5">
                  <div className="flex min-h-[22px] items-center justify-between gap-2">
                    <Delta delta={delta} good={good} />
                    <p className="truncate text-[11px] text-mute">{hint}</p>
                  </div>
                  <Sparkline values={trend.map((d) => d[spark])} color={color} />
                </div>
              </Card>
            </Link>
          )
        })}
      </div>
    </div>
  )
}

// Focused KPI strip for the Inventory & Analytics dashboard.
export function AnalyticsKPICards() {
  const { products, filteredOrders, range, metrics } = useData()
  const { cur } = metrics
  const analytics = useMemo(() => getProductAnalytics(filteredOrders, products, range), [filteredOrders, products, range])
  const pareto = useMemo(() => getPareto(filteredOrders, products, range), [filteredOrders, products, range])

  const urgentRunway = analytics.filter((r) => r.daysToStockout !== null && r.daysToStockout <= 14).length
  const outOfStock = products.filter((p) => p.stock === 0).length
  const lowStock = products.filter((p) => p.stock > 0 && p.stock <= 10).length
  const costValue = products.reduce((s, p) => s + p.stock * p.costPrice, 0)
  const retailValue = products.reduce((s, p) => s + p.stock * p.sellingPrice, 0)
  const totalUnits = products.reduce((s, p) => s + p.stock, 0)

  const classA = pareto.filter((p) => p.abc === 'A')
  const classAShare = classA.reduce((s, p) => s + p.share, 0)
  const fulfilled = cur.delivered + cur.returned
  const fulfilledReturnRate = fulfilled > 0 ? (cur.returned / fulfilled) * 100 : 0
  const negMarginCount = analytics.filter((r) => r.sales > 0 && r.marginPct < 0).length

  const cards = [
    {
      label: 'Reorder Alerts',
      value: `${urgentRunway}`,
      sub: urgentRunway > 0 ? 'SKUs with ≤14d runway' : 'No SKUs under 14d runway',
      badge: outOfStock > 0 ? `${outOfStock} out · ${lowStock} low` : `${lowStock} low stock`,
      tone: urgentRunway > 0 || outOfStock > 0 ? 'bad' : 'ok',
      color: urgentRunway > 0 ? C.loss : C.profit,
      icon: AlertTriangle,
      to: '/products',
    },
    {
      label: 'Stock Value (Cost)',
      value: formatKpiCurrency(costValue),
      title: `Stock value: ${formatCurrency(costValue)} (retail ${formatCurrency(retailValue)})`,
      sub: `Retail ${formatKpiCurrency(retailValue)} · ${formatKpiCount(totalUnits)} units`,
      badge: `${formatKpiCount(products.length)} SKUs`,
      tone: 'neutral',
      color: C.sales,
      icon: Boxes,
      to: '/products',
    },
    {
      label: 'Class A Concentration',
      value: `${classA.length} SKUs`,
      sub: `${formatPercent(classAShare)} of period revenue`,
      badge: negMarginCount > 0 ? `${negMarginCount} neg margin` : 'All positive margin',
      tone: negMarginCount > 0 ? 'warn' : 'ok',
      color: C.pipeline,
      icon: Layers,
      to: '/reports',
    },
    {
      label: 'Fulfilled Return Rate',
      value: formatPercent(fulfilledReturnRate),
      sub: `${cur.returned} returned of ${fulfilled} fulfilled`,
      badge: fulfilledReturnRate >= 15 ? 'Watch quality' : 'Within target',
      tone: fulfilledReturnRate >= 15 ? 'bad' : fulfilledReturnRate >= 8 ? 'warn' : 'ok',
      color: fulfilledReturnRate >= 15 ? C.loss : C.profit,
      icon: RotateCcw,
      to: '/orders?status=returned',
    },
  ]

  return (
    <div>
      <LiveRangeBar />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c, i) => (
          <Link key={c.label} to={c.to} className="group block h-full rounded-xl focus:outline-none" title={c.title}>
            <Card hover className="rise flex h-full flex-col p-5 group-focus-visible:ring-2 group-focus-visible:ring-accent" style={{ '--i': i + 1 }}>
              <div className="flex min-h-[32px] items-start justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{c.label}</p>
                <span
                  className="grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-transform duration-300 group-hover:scale-105"
                  style={{ background: `${c.color}18`, color: c.color }}
                >
                  <c.icon size={16} strokeWidth={SW} />
                </span>
              </div>
              <p className="mt-3 text-[24px] font-semibold leading-none tracking-[-0.025em] text-ink">{c.value}</p>
              <div className="mt-auto flex flex-col items-start gap-1.5 pt-3">
                <ChartPill tone={c.tone}>{c.badge}</ChartPill>
                <p className="w-full truncate text-[11px] text-mute">{c.sub}</p>
              </div>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  )
}

export function ChartCard({ title, subtitle, action, height = 280, isEmpty, index = 0, children }) {
  return (
    <Card hover className="rise p-5" style={{ '--i': index }}>
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-ink">{title}</h3>
          <p className="mt-0.5 text-[11px] text-mute">{subtitle}</p>
        </div>
        {action && <div className="flex flex-wrap items-center gap-1.5">{action}</div>}
      </div>
      <div style={{ height }}>
        {isEmpty ? <div className="flex h-full items-center"><EmptyState /></div> : children}
      </div>
    </Card>
  )
}

export function Live({ children }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-okBg px-2 py-[3px] text-[11px] font-medium text-okTx">
      <span className="h-1.5 w-1.5 rounded-full bg-ok motion-safe:animate-pulse" />
      {children}
    </span>
  )
}

export function MetricsStrip() {
  const { metrics } = useData()
  const d = metrics.derived
  const stats = [
    { label: 'Avg Order Value', value: d.aov, fmt: formatKpiCurrency, exact: formatCurrency, change: pctChange(d.aov, d.prevAov), kind: '%', sub: `${formatKpiCount(metrics.cur.delivered)} delivered` },
    { label: 'Net Margin', value: d.marginPct, fmt: formatPercent, exact: formatPercent, change: d.marginPct - d.prevMarginPct, kind: 'pp', sub: 'profit ÷ sales' },
    { label: 'Return Rate', value: d.returnRate, fmt: formatPercent, exact: formatPercent, change: d.returnRate - d.prevReturnRate, kind: 'pp', inverse: true, sub: `${formatKpiCount(metrics.cur.returned)} of ${formatKpiCount(metrics.cur.count)} orders` },
    { label: 'Sell-Through', value: d.sellThroughPct, fmt: formatPercent, exact: formatPercent, change: null, kind: '', sub: `${formatKpiCount(d.soldUnits)} shipped · ${formatKpiCount(d.stockUnits)} left` },
  ]
  return (
    <Card hover className="rise overflow-hidden" style={{ '--i': 6 }}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h3 className="text-sm font-semibold tracking-[-0.01em] text-ink">Unit Economics</h3>
        <Live>Live</Live>
      </div>
      <div className="grid grid-cols-2 divide-x divide-y divide-line xl:grid-cols-4 xl:divide-y-0">
        {stats.map(({ label, value, fmt, exact, change, kind, inverse, sub }) => {
          const good = change === null ? true : inverse ? change <= 0 : change >= 0
          return (
            <div key={label} className="px-5 py-4" title={`${label}: ${exact(value)}`}>
              <p className="text-[10px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</p>
              <p className="mt-1.5 text-[19px] font-semibold leading-none tracking-[-0.025em] text-ink">
                <AnimatedValue value={value} format={fmt} />
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                {change !== null && (
                  <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-semibold', good ? 'bg-okBg text-okTx' : 'bg-badBg text-badTx')}>
                    {change >= 0 ? <ArrowUpRight size={12} strokeWidth={2.25} /> : <ArrowDownRight size={12} strokeWidth={2.25} />}
                    {`${Math.abs(change).toFixed(kind === '%' ? 1 : 2)}${kind === '%' ? '%' : ' pp'}`}
                  </span>
                )}
                <p className="truncate text-[11px] text-mute">{sub}</p>
              </div>
            </div>
          )
        })}
      </div>
    </Card>
  )
}

const AREAS = [
  { key: 'sales', name: 'Sales', color: C.sales },
  { key: 'cost', name: 'Cost', color: C.cost },
  { key: 'profit', name: 'Net Profit', color: C.profit },
]

export function SalesTrendChart() {
  const { metrics, filteredOrders } = useData()
  const [visible, setVisible] = useState({ sales: true, cost: true, profit: true })
  const [mode, setMode] = useState('daily') // 'daily' | 'cumulative'
  const motion = !useMotion()

  const toggleSeries = (key) => {
    setVisible((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      return Object.values(next).some(Boolean) ? next : prev
    })
  }

  const data = useMemo(() => {
    if (mode === 'daily') return metrics.trend
    let sales = 0, cost = 0, profit = 0
    return metrics.trend.map((d) => {
      sales += d.sales; cost += d.cost; profit += d.profit
      return { ...d, sales, cost, profit }
    })
  }, [metrics.trend, mode])

  const avgDailySales = useMemo(() => {
    if (mode !== 'daily' || !metrics.trend.length) return 0
    return metrics.trend.reduce((s, d) => s + d.sales, 0) / metrics.trend.length
  }, [metrics.trend, mode])

  const controls = (
    <>
      <div className="flex flex-wrap items-center gap-1">
        {AREAS.map((a) => {
          const on = visible[a.key]
          return (
            <button
              key={a.key}
              type="button"
              aria-pressed={on}
              onClick={() => toggleSeries(a.key)}
              className={cx(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 ring-inset transition-all',
                on ? 'bg-subtle text-ink ring-line' : 'bg-transparent text-mute opacity-55 ring-transparent hover:opacity-90'
              )}
            >
              <span className="h-2 w-2 rounded-full" style={{ background: a.color }} />
              {a.name}
            </button>
          )
        })}
      </div>
      <div className="inline-flex rounded-lg border border-line bg-subtle p-0.5 text-[11px]">
        {[['daily', 'Daily'], ['cumulative', 'Cumulative']].map(([val, label]) => (
          <button
            key={val}
            type="button"
            aria-pressed={mode === val}
            onClick={() => setMode(val)}
            className={cx(
              'rounded-md px-2 py-0.5 font-medium transition',
              mode === val ? 'bg-card text-accent shadow-sm' : 'text-mute hover:text-ink'
            )}
          >
            {label}
          </button>
        ))}
      </div>
    </>
  )

  return (
    <ChartCard
      title="Sales, Cost & Profit Over Time"
      subtitle={mode === 'daily' ? 'Daily totals for delivered orders · click pills to filter series' : 'Running cumulative revenue, cost and net profit over the period'}
      action={controls}
      height={300}
      index={7}
      isEmpty={!filteredOrders.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 18, right: 16, left: 4, bottom: 4 }}>
          <defs>
            {AREAS.map((a) => (
              <linearGradient key={a.key} id={`area-${a.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={a.color} stopOpacity={0.34} />
                <stop offset="100%" stopColor={a.color} stopOpacity={0.01} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="date" {...AXIS} minTickGap={40} padding={{ left: 10, right: 10 }} tickFormatter={(d) => formatDate(d, 'dd MMM')} />
          <YAxis {...AXIS} width={50} tickFormatter={formatCompact} />
          {mode === 'daily' && visible.sales && avgDailySales > 0 && (
            <ReferenceLine
              y={avgDailySales}
              stroke={C.sales}
              strokeOpacity={0.45}
              strokeDasharray="4 4"
              label={{ value: `Avg ${formatCompact(avgDailySales)}`, position: 'insideTopRight', dy: -14, fill: C.sales, fontSize: 10, fontWeight: 600 }}
            />
          )}
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ stroke: C.axis, strokeWidth: 1, strokeDasharray: '3 3' }}
          />
          {AREAS.filter((a) => visible[a.key]).map((a, i) => (
            <Area
              key={a.key}
              type="monotone"
              dataKey={a.key}
              name={a.name}
              stroke={a.color}
              strokeWidth={2.2}
              fill={`url(#area-${a.key})`}
              dot={false}
              activeDot={{ r: 4.5, strokeWidth: 2, stroke: C.card }}
              animationDuration={motion ? 750 : 0}
              animationBegin={motion ? 80 + i * 70 : 0}
              animationEasing="ease-out"
            />
          ))}
        </AreaChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function ProfitLossChart() {
  const { products, filteredOrders } = useData()
  const data = useMemo(() => getProfitByProduct(filteredOrders, products), [filteredOrders, products])
  const motion = !useMotion()
  const gainCount = data.filter((d) => d.profit >= 0).length
  const lossCount = data.length - gainCount
  const badge = data.length ? (
    <>
      <ChartPill tone="ok">{gainCount} profitable</ChartPill>
      {lossCount > 0 && <ChartPill tone="bad">{lossCount} loss</ChartPill>}
    </>
  ) : null
  return (
    <ChartCard title="Profit vs Loss by Product" subtitle="Top 8 products by delivered revenue" action={badge} height={310} index={8} isEmpty={!data.length}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 10, right: 14, left: 8, bottom: 4 }}>
          <defs>
            <linearGradient id="bar-profit" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#63977B" />
              <stop offset="100%" stopColor="#37644F" />
            </linearGradient>
            <linearGradient id="bar-loss" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D87568" />
              <stop offset="100%" stopColor="#A93F37" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="name" {...AXIS} interval={0} angle={-30} textAnchor="end" height={68} tickMargin={6} tickFormatter={(n) => truncate(n, 14)} />
          <YAxis {...AXIS} width={50} tickFormatter={formatCompact} />
          <ReferenceLine y={0} stroke={C.axis} strokeOpacity={0.5} />
          <Tooltip content={<ChartTooltip dateLabel={false} />} cursor={{ fill: C.track }} />
          <Bar
            dataKey="profit"
            name="Profit"
            radius={[5, 5, 0, 0]}
            maxBarSize={32}
            animationDuration={motion ? 800 : 0}
            animationBegin={motion ? 120 : 0}
            animationEasing="ease-out"
          >
            {data.map((d) => (
              <Cell key={d.name} fill={d.profit >= 0 ? 'url(#bar-profit)' : 'url(#bar-loss)'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

function ActiveSlice(props) {
  const { cx: x, cy: y, innerRadius, outerRadius, startAngle, endAngle, fill } = props
  return (
    <g>
      <Sector cx={x} cy={y} innerRadius={innerRadius} outerRadius={outerRadius + 8} startAngle={startAngle} endAngle={endAngle} fill={fill} fillOpacity={0.18} />
      <Sector cx={x} cy={y} innerRadius={innerRadius - 2} outerRadius={outerRadius + 4} startAngle={startAngle} endAngle={endAngle} fill={fill} cornerRadius={3} />
    </g>
  )
}

function Donut({ data, colors, center, label, money }) {
  const motion = !useMotion()
  const [active, setActive] = useState(null)
  const total = data.reduce((s, d) => s + d.value, 0)
  const current = active !== null ? data[active] : null
  const activePct = current && total ? Math.round((current.value / total) * 100) : null
  const displayCenter = current ? (money ? formatCompact(current.value) : current.value) : center
  const displayLabel = current ? `${activePct}% · ${truncate(current.name, 11)}` : label

  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 sm:flex-row sm:gap-5">
      <div className="relative h-[180px] w-[180px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={58}
              outerRadius={80}
              paddingAngle={2.5}
              cornerRadius={3}
              stroke="none"
              activeIndex={active ?? undefined}
              activeShape={ActiveSlice}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(null)}
              animationDuration={motion ? 750 : 0}
              animationBegin={motion ? 120 : 0}
              animationEasing="ease-out"
            >
              {data.map((d, i) => (
                <Cell
                  key={d.name}
                  fill={colors[i % colors.length]}
                  fillOpacity={active === null || active === i ? 1 : 0.4}
                />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip money={money} dateLabel={false} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center px-3 text-center">
          <span className="text-[18px] font-semibold tracking-[-0.02em] text-ink">{displayCenter}</span>
          <span className="mt-0.5 max-w-full truncate text-[10px] font-medium uppercase tracking-[0.06em] text-mute">{displayLabel}</span>
        </div>
      </div>
      <ul className="w-full min-w-0 flex-1 space-y-1">
        {data.map((d, i) => {
          const pct = total ? Math.round((d.value / total) * 100) : 0
          const color = colors[i % colors.length]
          return (
            <li
              key={d.name}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              className={cx(
                'rounded-md px-2 py-1 text-xs transition-colors duration-150',
                active === i ? 'bg-subtle' : 'hover:bg-subtle/70'
              )}
            >
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} />
                <span className="min-w-0 flex-1 truncate text-ink2">{d.name}</span>
                <span className="font-semibold text-ink">{money ? formatCurrency(d.value) : d.value}</span>
                <span className="w-9 text-right text-mute">{total ? `${pct}%` : '—'}</span>
              </div>
              <div className="mt-1 h-[2px] w-full overflow-hidden rounded-full bg-line/70">
                <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, background: color, opacity: active === null || active === i ? 0.9 : 0.35 }} />
              </div>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

export function VendorSalesChart() {
  const { products, vendors, filteredOrders } = useData()
  const data = useMemo(() => getSalesByVendor(filteredOrders, products, vendors), [filteredOrders, products, vendors])
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <ChartCard
      title="Sales by Vendor"
      subtitle="Delivered revenue share · hover slice or row to inspect"
      action={data.length ? <ChartPill>{data.length} active</ChartPill> : null}
      height={310}
      index={9}
      isEmpty={total === 0}
    >
      <Donut data={data} colors={PALETTE.slice(0, 6)} center={formatCompact(total)} label="Total" money />
    </ChartCard>
  )
}

export function OrderStatusChart() {
  const { filteredOrders } = useData()
  const data = useMemo(() => getOrderStatus(filteredOrders), [filteredOrders])
  const delivered = data.find((d) => d.name === 'Delivered')?.value ?? 0
  const fulfillment = filteredOrders.length ? Math.round((delivered / filteredOrders.length) * 100) : 0
  return (
    <ChartCard
      title="Order Status"
      subtitle="Delivered, pending and returned breakdown"
      action={filteredOrders.length ? <ChartPill tone="ok">{fulfillment}% delivered</ChartPill> : null}
      height={290}
      index={10}
      isEmpty={!filteredOrders.length}
    >
      <Donut data={data} colors={[C.profit, C.pipeline, C.loss]} center={filteredOrders.length} label="Orders" />
    </ChartCard>
  )
}

export function TopProductsChart() {
  const { products, filteredOrders, metrics } = useData()
  const data = useMemo(() => getTopProducts(filteredOrders, products, 5), [filteredOrders, products])
  const motion = !useMotion()
  const topSum = data.reduce((s, d) => s + d.revenue, 0)
  const share = metrics.cur.sales > 0 ? Math.round((topSum / metrics.cur.sales) * 100) : 0
  return (
    <ChartCard
      title="Top 5 Products"
      subtitle="By delivered revenue"
      action={data.length ? <ChartPill tone="neutral">{share}% of total sales</ChartPill> : null}
      height={290}
      index={11}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 8, right: 56, left: 4, bottom: 4 }}>
          <defs>
            <linearGradient id="bar-revenue" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#91421F" />
              <stop offset="100%" stopColor="#D4834F" />
            </linearGradient>
          </defs>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={128} {...AXIS} tick={{ ...AXIS.tick, fill: C.ink2 }} tickFormatter={(n) => truncate(n, 16)} />
          <Tooltip content={<ChartTooltip dateLabel={false} />} cursor={{ fill: C.track }} />
          <Bar
            dataKey="revenue"
            name="Revenue"
            fill="url(#bar-revenue)"
            radius={[0, 6, 6, 0]}
            maxBarSize={18}
            background={{ fill: C.track, radius: [0, 6, 6, 0] }}
            animationDuration={motion ? 800 : 0}
            animationBegin={motion ? 120 : 0}
            animationEasing="ease-out"
          >
            <LabelList
              dataKey="revenue"
              position="right"
              formatter={formatCompact}
              offset={12}
              style={{ fontSize: 11, fill: C.ink2, fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

function DataTooltip({ active, payload, rows }) {
  if (!active || !payload?.length) return null
  const d = payload[0]?.payload
  if (!d) return null
  return (
    <div className="rounded-lg border border-line bg-card/95 px-3 py-2.5 shadow-toast backdrop-blur-sm">
      <p className="mb-1.5 max-w-[200px] text-[11px] font-semibold text-ink">{d.name}</p>
      <ul className="space-y-1">
        {rows.map(({ key, label, fmt, color }) => (
          <li key={key} className="flex items-center gap-3 text-xs">
            <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color ?? C.axis }} />
            <span className="min-w-0 flex-1 text-ink2">{label ?? key.replace(/^./, (c) => c.toUpperCase())}</span>
            <span className="font-semibold text-ink">{d[key] === undefined ? '—' : fmt ? fmt(d[key]) : d[key]}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

const marginTone = (m) => (m >= 20 ? C.profit : m >= 0 ? C.pipeline : C.loss)

export function MarginScatterChart() {
  const { products, filteredOrders, range } = useData()
  const data = useMemo(
    () => getProductAnalytics(filteredOrders, products, range).filter((r) => r.sales > 0),
    [filteredOrders, products, range]
  )
  const avgSales = data.length ? data.reduce((s, d) => s + d.sales, 0) / data.length : 0
  const motion = !useMotion()
  const legend = data.length ? (
    <>
      <ChartPill tone="ok" dot={C.profit}>≥20%</ChartPill>
      <ChartPill tone="warn" dot={C.pipeline}>0–20%</ChartPill>
      <ChartPill tone="bad" dot={C.loss}>&lt;0%</ChartPill>
    </>
  ) : null

  return (
    <ChartCard
      title="Revenue vs Margin"
      subtitle="Bubble size = units sold · top-right = star performers"
      action={legend}
      height={320}
      index={6}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 14, right: 18, left: 4, bottom: 8 }}>
          <CartesianGrid stroke={C.grid} />
          <XAxis type="number" dataKey="sales" name="Revenue" {...AXIS} minTickGap={34} tickFormatter={formatCompact} domain={[0, 'auto']} padding={{ left: 10, right: 16 }} />
          <YAxis type="number" dataKey="marginPct" name="Margin" unit="%" width={52} {...AXIS} />
          <ZAxis type="number" dataKey="deliveredUnits" range={[80, 520]} name="Units" />
          <ReferenceLine y={0} stroke={C.loss} strokeOpacity={0.5} strokeDasharray="4 4" />
          <ReferenceLine y={20} stroke={C.profit} strokeOpacity={0.4} strokeDasharray="4 4" />
          {avgSales > 0 && <ReferenceLine x={avgSales} stroke={C.axis} strokeOpacity={0.35} strokeDasharray="4 4" />}
          <Tooltip
            cursor={{ strokeDasharray: '3 3', stroke: C.axis }}
            content={
              <DataTooltip
                rows={[
                  { key: 'sales', label: 'Revenue', fmt: formatCurrency, color: C.sales },
                  { key: 'marginPct', label: 'Margin', fmt: formatPercent, color: C.profit },
                  { key: 'deliveredUnits', label: 'Units sold', fmt: (n) => `${n} units`, color: C.axis },
                ]}
              />
            }
          />
          <Scatter data={data} stroke={C.card} strokeWidth={1.5} fillOpacity={0.85} animationDuration={motion ? 700 : 0}>
            {data.map((d) => (
              <Cell key={d.id} fill={marginTone(d.marginPct)} />
            ))}
          </Scatter>
        </ScatterChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function StockoutChart() {
  const { products, filteredOrders, range } = useData()
  const navigate = useNavigate()
  const data = useMemo(
    () =>
      getProductAnalytics(filteredOrders, products, range)
        .filter((r) => r.daysToStockout !== null)
        .sort((a, b) => a.daysToStockout - b.daysToStockout)
        .slice(0, 8)
        .map((r) => ({ name: r.name, days: r.daysToStockout, stock: r.stock })),
    [filteredOrders, products, range]
  )
  const motion = !useMotion()
  const urgent = data.filter((d) => d.days <= 14).length
  const fillFor = (d) => (d.days <= 14 ? 'url(#bar-ret-bad)' : d.days <= 30 ? 'url(#bar-ret-warn)' : 'url(#bar-runway-ok)')
  const badge = data.length
    ? urgent > 0
      ? <ChartPill tone="bad">{urgent} urgent ≤14d</ChartPill>
      : <ChartPill tone="ok">Runway healthy</ChartPill>
    : null

  return (
    <ChartCard
      title="Days of Stock Left"
      subtitle="Projected runway at window's sell rate · click bar to inspect"
      action={badge}
      height={320}
      index={5}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 22, right: 48, left: 4, bottom: 4 }}>
          <defs>
            <linearGradient id="bar-ret-bad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#A93F37" />
              <stop offset="100%" stopColor="#D87568" />
            </linearGradient>
            <linearGradient id="bar-ret-warn" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#9A5D1F" />
              <stop offset="100%" stopColor="#D18A3D" />
            </linearGradient>
            <linearGradient id="bar-runway-ok" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#37644F" />
              <stop offset="100%" stopColor="#63977B" />
            </linearGradient>
          </defs>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={128} {...AXIS} tick={{ ...AXIS.tick, fill: C.ink2 }} tickFormatter={(n) => truncate(n, 16)} />
          <ReferenceLine x={14} stroke={C.loss} strokeOpacity={0.55} strokeDasharray="4 4" label={{ value: '14d reorder', position: 'top', dy: -4, fill: C.loss, fontSize: 10, fontWeight: 600 }} />
          <Bar
            dataKey="days"
            name="Days left"
            radius={[0, 6, 6, 0]}
            maxBarSize={18}
            background={{ fill: C.track, radius: [0, 6, 6, 0] }}
            className="cursor-pointer"
            onClick={(d) => navigate(`/products?search=${encodeURIComponent(d?.payload?.name ?? d?.name ?? '')}`)}
            animationDuration={motion ? 800 : 0}
            animationEasing="ease-out"
          >
            {data.map((d) => (
              <Cell key={d.name} fill={fillFor(d)} />
            ))}
            <LabelList
              dataKey="days"
              position="right"
              formatter={(v) => `${Math.round(v)}d`}
              offset={10}
              style={{ fontSize: 11, fill: C.ink2, fontWeight: 600 }}
            />
          </Bar>
          <Tooltip content={<DataTooltip rows={[{ key: 'days', label: 'Runway', fmt: (n) => `${n.toFixed(0)} days` }, { key: 'stock', label: 'Units in stock', fmt: (n) => `${n} in stock` }]} />} cursor={{ fill: C.track }} />
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

export function ReturnRateChart() {
  const { products, filteredOrders, range } = useData()
  const data = useMemo(() => getReturnRateByProduct(filteredOrders, products, range), [filteredOrders, products, range])
  const motion = !useMotion()
  const peak = data.reduce((m, d) => Math.max(m, d.returnRate), 0)
  return (
    <ChartCard
      title="Return Rate by Product"
      subtitle="Returned ÷ fulfilled orders · worst 8 shown"
      action={data.length ? <ChartPill tone={peak >= 20 ? 'bad' : peak >= 10 ? 'warn' : 'ok'}>Peak {peak.toFixed(0)}%</ChartPill> : null}
      height={320}
      index={7}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 18, right: 14, left: 8, bottom: 4 }}>
          <defs>
            <linearGradient id="ret-bad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D87568" />
              <stop offset="100%" stopColor="#A93F37" />
            </linearGradient>
            <linearGradient id="ret-warn" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#D18A3D" />
              <stop offset="100%" stopColor="#9A5D1F" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="name" {...AXIS} interval={0} angle={-30} textAnchor="end" height={68} tickMargin={6} tickFormatter={(n) => truncate(n, 14)} />
          <YAxis {...AXIS} width={48} unit="%" domain={[0, (max) => Math.max(25, Math.ceil((max || 0) * 1.15))]} />
          <ReferenceLine y={20} stroke={C.loss} strokeOpacity={0.5} strokeDasharray="4 4" label={{ value: '20% alert', position: 'insideTopRight', dy: -14, fill: C.loss, fontSize: 10, fontWeight: 600 }} />
          <Tooltip
            content={<DataTooltip rows={[{ key: 'returnRate', label: 'Return rate', fmt: formatPercent, color: C.loss }, { key: 'returned', label: 'Returned', fmt: (n) => `${n} returned`, color: C.pipeline }, { key: 'delivered', label: 'Delivered', fmt: (n) => `${n} delivered`, color: C.profit }]} />}
            cursor={{ fill: C.track }}
          />
          <Bar dataKey="returnRate" name="Return rate" radius={[5, 5, 0, 0]} maxBarSize={32} animationDuration={motion ? 800 : 0} animationEasing="ease-out">
            {data.map((d) => (
              <Cell key={d.name} fill={d.returnRate >= 20 ? 'url(#ret-bad)' : d.returnRate >= 10 ? 'url(#ret-warn)' : C.cost} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

const ABC_COLORS = { A: C.sales, B: C.profit, C: C.cost }
export function ParetoChart() {
  const { products, filteredOrders, range } = useData()
  const data = useMemo(() => getPareto(filteredOrders, products, range), [filteredOrders, products, range])
  const motion = !useMotion()
  const abcLegend = data.length ? (
    <>
      <ChartPill dot={ABC_COLORS.A}>A ≤80%</ChartPill>
      <ChartPill dot={ABC_COLORS.B}>B ≤95%</ChartPill>
      <ChartPill dot={ABC_COLORS.C}>C</ChartPill>
    </>
  ) : null

  return (
    <ChartCard
      title="Revenue Concentration (Pareto)"
      subtitle="Bars = product revenue · line = running share (dashed = 80%)"
      action={abcLegend}
      height={320}
      index={6}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 14, right: 12, left: 8, bottom: 4 }}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="name" {...AXIS} interval={0} angle={-30} textAnchor="end" height={68} tickMargin={6} tickFormatter={(n) => truncate(n, 14)} />
          <YAxis yAxisId="rev" {...AXIS} width={50} tickFormatter={formatCompact} />
          <YAxis yAxisId="cum" orientation="right" width={44} domain={[0, 100]} unit="%" {...AXIS} tick={{ ...AXIS.tick, fill: C.pipeline }} />
          <ReferenceLine yAxisId="cum" y={80} stroke={C.pipeline} strokeOpacity={0.5} strokeDasharray="4 4" />
          <Tooltip
            content={
              <DataTooltip
                rows={[
                  { key: 'sales', label: 'Revenue', fmt: formatCurrency, color: C.sales },
                  { key: 'cumulativePct', label: 'Cumulative share', fmt: formatPercent, color: C.pipeline },
                  { key: 'abc', label: 'ABC class', fmt: (v) => `Class ${v}`, color: C.axis },
                ]}
              />
            }
            cursor={{ fill: C.track }}
          />
          <Bar yAxisId="rev" dataKey="sales" name="Revenue" radius={[5, 5, 0, 0]} maxBarSize={30} animationDuration={motion ? 800 : 0} animationEasing="ease-out">
            {data.map((d) => (
              <Cell key={d.name} fill={ABC_COLORS[d.abc]} />
            ))}
          </Bar>
          <Line yAxisId="cum" type="monotone" dataKey="cumulativePct" name="Cumulative %" stroke={C.pipeline} strokeWidth={2.2} dot={{ r: 3.5, fill: C.pipeline, stroke: C.card, strokeWidth: 1.5 }} activeDot={{ r: 5 }} animationDuration={motion ? 900 : 0} />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

function skuHealthBadge(r) {
  if (r.stock === 0) return { tone: 'bad', label: 'Out of stock' }
  if (r.marginPct < 0 && r.sales > 0) return { tone: 'bad', label: 'Negative margin' }
  if (r.daysToStockout !== null && r.daysToStockout <= 14) return { tone: 'bad', label: 'Reorder ≤14d' }
  if (r.returnRate >= 20) return { tone: 'warn', label: 'High returns' }
  if (r.daysToStockout !== null && r.daysToStockout <= 30) return { tone: 'warn', label: 'Low runway' }
  return { tone: 'ok', label: 'Healthy' }
}

// Detailed SKU health matrix on the Inventory & Analytics dashboard.
export function SkuHealthTable() {
  const { products, filteredOrders, range } = useData()
  const rows = useMemo(() => {
    const paretoMap = Object.fromEntries(getPareto(filteredOrders, products, range).map((x) => [x.name, x.abc]))
    return getProductAnalytics(filteredOrders, products, range)
      .map((r) => ({ ...r, abc: paretoMap[r.name] ?? '—', health: skuHealthBadge(r) }))
      .sort((a, b) => {
        const rank = { bad: 0, warn: 1, ok: 2 }
        const diff = rank[a.health.tone] - rank[b.health.tone]
        if (diff !== 0) return diff
        return b.sales - a.sales
      })
  }, [filteredOrders, products, range])

  if (!rows.length) return null

  return (
    <Card className="rise overflow-hidden" style={{ '--i': 8 }}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
        <div>
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-ink">SKU Health & Action Matrix</h3>
          <p className="mt-0.5 text-[11px] text-mute">Prioritized by stockout risk, negative margin and return rate in the selected period</p>
        </div>
        <Link to="/products" className="text-xs font-medium text-accent hover:underline">
          Manage catalogue →
        </Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-line bg-subtle text-[11px] font-semibold uppercase tracking-[0.06em] text-ink2">
              <th className="px-4 py-2.5 text-left">Product</th>
              <th className="px-4 py-2.5 text-right">Stock</th>
              <th className="px-4 py-2.5 text-right">Runway</th>
              <th className="px-4 py-2.5 text-right">Revenue</th>
              <th className="px-4 py-2.5 text-right">Margin</th>
              <th className="px-4 py-2.5 text-right">Return Rate</th>
              <th className="px-4 py-2.5 text-center">ABC</th>
              <th className="px-4 py-2.5 text-right">Status</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-line/70 transition-colors last:border-b-0 hover:bg-accent-soft/40">
                <td className="px-4 py-2.5 font-medium text-ink">
                  <Link to={`/products?search=${encodeURIComponent(r.name)}`} className="hover:text-accent hover:underline">
                    {r.name}
                  </Link>
                </td>
                <td className="px-4 py-2.5 text-right text-ink2">{r.stock}</td>
                <td className="px-4 py-2.5 text-right font-medium text-ink">
                  {r.daysToStockout === null ? <span className="text-mute">—</span> : `${Math.round(r.daysToStockout)}d`}
                </td>
                <td className="px-4 py-2.5 text-right text-ink">{formatCurrency(r.sales)}</td>
                <td className={cx('px-4 py-2.5 text-right font-medium', r.marginPct < 0 ? 'text-bad' : r.marginPct >= 20 ? 'text-ok' : 'text-ink2')}>
                  {r.sales > 0 ? formatPercent(r.marginPct) : '—'}
                </td>
                <td className={cx('px-4 py-2.5 text-right', r.returnRate >= 20 ? 'font-medium text-bad' : 'text-ink2')}>
                  {r.delivered + r.returned > 0 ? formatPercent(r.returnRate) : '—'}
                </td>
                <td className="px-4 py-2.5 text-center">
                  {r.abc !== '—' ? <ChartPill>{r.abc}</ChartPill> : <span className="text-mute">—</span>}
                </td>
                <td className="px-4 py-2.5 text-right">
                  <Badge tone={r.health.tone}>{r.health.label}</Badge>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  )
}
