import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, LabelList, Legend, Line, Pie, PieChart, ReferenceLine, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis, ZAxis } from 'recharts'
import { ArrowDownRight, ArrowUpRight, CalendarDays, Clock, Minus, ShoppingCart, TrendingUp, Wallet } from 'lucide-react'
import { Card, EmptyState } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { getPareto, getProductAnalytics, getOrderStatus, getProfitByProduct, getReturnRateByProduct, getSalesByVendor, getTopProducts } from '../utils/chartData.js'
import { pctChange } from '../utils/metrics.js'
import { formatCompact, formatCurrency, formatDate, formatDuration, formatPercent, truncate } from '../utils/format.js'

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
  grid: '#EFE5D9',
  axis: '#988575',
  track: '#F4EDE4',
}
// Donut slices stay within one analogous family pair so the wheel reads as a set.
export const PALETTE = ['#B85C2D', '#477A63', '#D18A3D', '#7F6959', '#C47762', '#988575', '#C94F45', '#526B5C']

export const AXIS = { tick: { fontSize: 11, fill: C.axis }, tickLine: false, axisLine: false, tickMargin: 10 }
const LEGEND = { iconType: 'circle', iconSize: 7, wrapperStyle: { paddingTop: 10, fontSize: 12 } }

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
          <stop offset="0%" stopColor={color} stopOpacity="0.24" />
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
        strokeWidth="1.4"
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

// Definitions live in utils/metrics.js#liveMetrics: one pass over the orders for
// the whole page, so a KPI, its sparkline and the charts always agree.
// The Orders card counts every status, so the hint has to name all three or the
// split under it looks like it does not add up. Returned is only listed when a
// window actually has one, to keep the hint inside the card width.
const orderSplit = (c) =>
  [`${c.delivered} delivered`, `${c.pending} pending`, c.returned ? `${c.returned} returned` : null].filter(Boolean).join(' / ')

export function KPICards() {
  const { metrics, range, now, dayPct } = useData()
  const { cur, prev, today, trend, rangeLabel } = metrics
  const cards = [
    { label: 'Total Sales', hint: 'delivered revenue', fmt: formatCurrency, now: cur.sales, was: prev.sales, spark: 'sales', color: C.sales, icon: TrendingUp },
    { label: 'Net Profit', hint: 'after returned COGS', fmt: formatCurrency, now: cur.netProfit, was: prev.netProfit, spark: 'profit', color: C.profit, icon: Wallet },
    { label: 'Pending Pipeline', hint: 'booked, not shipped', fmt: formatCurrency, now: cur.pipeline, was: prev.pipeline, spark: 'pipeline', color: C.pipeline, icon: Clock },
    { label: 'Total Loss', hint: 'returns + negative margin', fmt: formatCurrency, now: cur.loss, was: prev.loss, spark: 'loss', color: C.loss, icon: ArrowDownRight, inverse: true },
    { label: 'Orders', hint: orderSplit(cur), fmt: (n) => Math.round(n).toLocaleString('en-US'), now: cur.count, was: prev.count, spark: 'count', color: C.sales, icon: ShoppingCart },
  ]
  return (
    <div>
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
            Today so far <span className="font-semibold text-ink">{today.count}</span> orders ·{' '}
            <span className="font-semibold text-ink">{formatCurrency(today.sales)}</span>
          </span>
          {/* partial-day bar: grows with the clock, not with a refresh */}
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
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {cards.map(({ label, hint, fmt, now: value, was, spark, color, icon: Icon, inverse }, i) => {
          const delta = pctChange(value, was)
          const good = delta === null ? true : inverse ? delta <= 0 : delta >= 0
          return (
            <Card key={label} hover className="rise p-5" style={{ '--i': i + 1 }}>
              <div className="flex items-start justify-between gap-3">
                <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-mute">{label}</p>
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg" style={{ background: `${color}14`, color }}>
                  <Icon size={16} strokeWidth={SW} />
                </span>
              </div>
              <p className="mt-3 text-[26px] font-semibold leading-none tracking-[-0.025em] text-ink">
                <AnimatedValue value={value} format={fmt} />
              </p>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <Delta delta={delta} good={good} />
                <p className="truncate text-[11px] text-mute">{hint}</p>
              </div>
              <Sparkline values={trend.map((d) => d[spark])} color={color} />
            </Card>
          )
        })}
      </div>
    </div>
  )
}

export function ChartCard({ title, subtitle, action, height = 280, isEmpty, index = 0, children }) {
  return (
    <Card hover className="rise p-5" style={{ '--i': index }}>
      <div className="mb-5 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold tracking-[-0.01em] text-ink">{title}</h3>
          <p className="mt-0.5 text-[11px] text-mute">{subtitle}</p>
        </div>
        {action}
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

// Unit economics derived from the same live pass: they move the instant an order
// changes, no refresh involved.
export function MetricsStrip() {
  const { metrics, now } = useData()
  const d = metrics.derived
  const rollover = metrics.window.end.getTime() - now.getTime()
  const stats = [
    { label: 'Avg Order Value', value: d.aov, fmt: formatCurrency, change: pctChange(d.aov, d.prevAov), kind: '%', sub: `${metrics.cur.delivered} delivered orders` },
    { label: 'Net Margin', value: d.marginPct, fmt: formatPercent, change: d.marginPct - d.prevMarginPct, kind: 'pp', sub: 'net profit ÷ delivered sales' },
    { label: 'Return Rate', value: d.returnRate, fmt: formatPercent, change: d.returnRate - d.prevReturnRate, kind: 'pp', inverse: true, sub: `${metrics.cur.returned} of ${metrics.cur.count} total orders` },
    { label: 'Sell-Through', value: d.sellThroughPct, fmt: formatPercent, change: null, kind: '', sub: `${d.soldUnits} shipped · ${d.stockUnits} units in stock` },
  ]
  return (
    <Card hover className="rise overflow-hidden" style={{ '--i': 6 }}>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
        <h3 className="text-sm font-semibold tracking-[-0.01em] text-ink">Unit Economics</h3>
        <div className="flex items-center gap-2 text-[11px] text-mute">
          <Live>recalculates on every change</Live>
          <span className="hidden sm:inline">· window rolls over in {formatDuration(rollover)}</span>
        </div>
      </div>
      <div className="grid grid-cols-2 divide-x divide-y divide-line xl:grid-cols-4 xl:divide-y-0">
        {stats.map(({ label, value, fmt, change, kind, inverse, sub }) => {
          const good = change === null ? true : inverse ? change <= 0 : change >= 0
          return (
            <div key={label} className="px-5 py-4">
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
  const data = metrics.trend
  const motion = !useMotion()
  return (
    <ChartCard
      title="Sales, Cost & Profit Over Time"
      subtitle="Daily totals for delivered orders · returns are charged against profit"
      height={260}
      index={7}
      isEmpty={!filteredOrders.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
          <defs>
            {AREAS.map((a) => (
              <linearGradient key={a.key} id={`area-${a.key}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={a.color} stopOpacity={0.3} />
                <stop offset="100%" stopColor={a.color} stopOpacity={0.02} />
              </linearGradient>
            ))}
          </defs>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="date" {...AXIS} minTickGap={28} tickFormatter={(d) => formatDate(d, 'dd MMM')} />
          <YAxis {...AXIS} width={48} tickFormatter={formatCompact} />
          <Tooltip
            content={<ChartTooltip />}
            cursor={{ stroke: C.axis, strokeWidth: 1, strokeDasharray: '3 3' }}
          />
          <Legend {...LEGEND} formatter={(v) => <span className="text-xs text-ink2">{v}</span>} />
          {AREAS.map((a, i) => (
            <Area
              key={a.key}
              type="monotone"
              dataKey={a.key}
              name={a.name}
              stroke={a.color}
              strokeWidth={2}
              fill={`url(#area-${a.key})`}
              dot={false}
              activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
              animationDuration={motion ? 800 : 0}
              animationBegin={motion ? 120 + i * 90 : 0}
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
  return (
    <ChartCard title="Profit vs Loss by Product" subtitle="Top 8 products by delivered revenue" index={8} isEmpty={!data.length}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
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
          <XAxis dataKey="name" {...AXIS} interval={0} tickFormatter={(n) => truncate(n, 10)} />
          <YAxis {...AXIS} width={48} tickFormatter={formatCompact} />
          <ReferenceLine y={0} stroke={C.axis} strokeOpacity={0.5} />
          <Tooltip content={<ChartTooltip dateLabel={false} />} cursor={{ fill: C.track }} />
          <Bar
            dataKey="profit"
            name="Profit"
            radius={[5, 5, 0, 0]}
            maxBarSize={34}
            animationDuration={motion ? 800 : 0}
            animationBegin={motion ? 150 : 0}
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

function Donut({ data, colors, center, label, money }) {
  const motion = !useMotion()
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <div className="flex h-full items-center gap-6">
      <div className="relative h-[190px] w-[190px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius={62}
              outerRadius={85}
              paddingAngle={2}
              cornerRadius={3}
              stroke="none"
              animationDuration={motion ? 800 : 0}
              animationBegin={motion ? 150 : 0}
              animationEasing="ease-out"
            >
              {data.map((d, i) => (
                <Cell key={d.name} fill={colors[i % colors.length]} />
              ))}
            </Pie>
            <Tooltip content={<ChartTooltip money={money} dateLabel={false} />} />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-[18px] font-semibold tracking-[-0.02em] text-ink">{center}</span>
          <span className="mt-0.5 text-[10px] font-medium uppercase tracking-[0.08em] text-mute">{label}</span>
        </div>
      </div>
      <ul className="min-w-0 flex-1 space-y-1">
        {data.map((d, i) => (
          <li key={d.name} className="flex items-center gap-2.5 rounded-md px-1.5 py-1 text-xs transition-colors duration-150 hover:bg-subtle">
            <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: colors[i % colors.length] }} />
            <span className="min-w-0 flex-1 truncate text-ink2">{d.name}</span>
            <span className="font-semibold text-ink">{money ? formatCurrency(d.value) : d.value}</span>
            <span className="w-11 text-right text-mute">{total ? `${Math.round((d.value / total) * 100)}%` : '—'}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function VendorSalesChart() {
  const { products, vendors, filteredOrders } = useData()
  const data = useMemo(() => getSalesByVendor(filteredOrders, products, vendors), [filteredOrders, products, vendors])
  const total = data.reduce((s, d) => s + d.value, 0)
  return (
    <ChartCard title="Sales by Vendor" subtitle="Delivered revenue share in the selected period" index={9} isEmpty={total === 0}>
      <Donut data={data} colors={PALETTE.slice(0, 6)} center={formatCompact(total)} label="Total" money />
    </ChartCard>
  )
}

export function OrderStatusChart() {
  const { filteredOrders } = useData()
  const data = useMemo(() => getOrderStatus(filteredOrders), [filteredOrders])
  return (
    <ChartCard title="Order Status" subtitle="Delivered, pending and returned" index={10} isEmpty={!filteredOrders.length}>
      <Donut data={data} colors={[C.profit, C.pipeline, C.loss]} center={filteredOrders.length} label="Orders" />
    </ChartCard>
  )
}

export function TopProductsChart() {
  const { products, filteredOrders } = useData()
  const data = useMemo(() => getTopProducts(filteredOrders, products, 5), [filteredOrders, products])
  const motion = !useMotion()
  return (
    <ChartCard title="Top 5 Products" subtitle="By delivered revenue" index={11} isEmpty={!data.length}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 54, left: 0, bottom: 4 }}>
          <defs>
            <linearGradient id="bar-revenue" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#91421F" />
              <stop offset="100%" stopColor="#D4834F" />
            </linearGradient>
          </defs>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={122} {...AXIS} tick={{ ...AXIS.tick, fill: '#6A5546' }} tickFormatter={(n) => truncate(n, 16)} />
          <Tooltip content={<ChartTooltip dateLabel={false} />} cursor={{ fill: C.track }} />
          <Bar
            dataKey="revenue"
            name="Revenue"
            fill="url(#bar-revenue)"
            radius={[0, 6, 6, 0]}
            maxBarSize={16}
            background={{ fill: C.track, radius: [0, 6, 6, 0] }}
            animationDuration={motion ? 800 : 0}
            animationBegin={motion ? 150 : 0}
            animationEasing="ease-out"
          >
            <LabelList
              dataKey="revenue"
              position="right"
              formatter={formatCompact}
              offset={12}
              style={{ fontSize: 11, fill: '#6A5546', fontWeight: 600 }}
            />
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// Card tooltip that reads display fields straight off the datum, so scatter and
// rate charts can mix money, percent and unit counts in one hover.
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

// x = delivered revenue, y = margin %: the bottom-right quadrant (big revenue,
// thin margin) is where pricing attention pays off first.
export function MarginScatterChart() {
  const { products, filteredOrders, range } = useData()
  const data = useMemo(
    () => getProductAnalytics(filteredOrders, products, range).filter((r) => r.sales > 0),
    [filteredOrders, products, range]
  )
  const motion = !useMotion()
  return (
    <ChartCard
      title="Revenue vs Margin"
      subtitle="Bubble size = delivered units · ideal products sit top-right"
      index={12}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ScatterChart margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
          <CartesianGrid stroke={C.grid} />
          <XAxis type="number" dataKey="sales" name="Revenue" {...AXIS} tickFormatter={formatCompact} domain={[0, 'auto']} />
          <YAxis type="number" dataKey="marginPct" name="Margin" unit="%" width={48} {...AXIS} />
          <ZAxis type="number" dataKey="deliveredUnits" range={[60, 480]} name="Units" />
          <ReferenceLine y={0} stroke={C.loss} strokeOpacity={0.45} strokeDasharray="4 4" />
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
          <Scatter data={data} fill={C.sales} fillOpacity={0.65} strokeWidth={0} animationDuration={motion ? 700 : 0} />
        </ScatterChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// Runway = stock ÷ average daily sold units in the selected window. Bars under
// the 14-day line need a reorder decision now, not next month.
export function StockoutChart() {
  const { products, filteredOrders, range } = useData()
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
  const color = (d) => (d.days <= 14 ? C.loss : d.days <= 30 ? C.pipeline : C.profit)
  return (
    <ChartCard
      title="Days of Stock Left"
      subtitle="Projected runway at the window's sell rate · red ≤ 14 days"
      index={13}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 4, right: 48, left: 0, bottom: 4 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={122} {...AXIS} tick={{ ...AXIS.tick, fill: '#6A5546' }} tickFormatter={(n) => truncate(n, 16)} />
          <ReferenceLine x={14} stroke={C.loss} strokeOpacity={0.5} strokeDasharray="4 4" />
          <Bar dataKey="days" name="Days left" radius={[0, 6, 6, 0]} maxBarSize={16} animationDuration={motion ? 800 : 0} animationEasing="ease-out">
            {data.map((d) => (
              <Cell key={d.name} fill={color(d)} />
            ))}
            <LabelList
              dataKey="days"
              position="right"
              formatter={(v) => `${Math.round(v)}d`}
              offset={10}
              style={{ fontSize: 11, fill: '#6A5546', fontWeight: 600 }}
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
  return (
    <ChartCard
      title="Return Rate by Product"
      subtitle="Returned ÷ fulfilled orders · worst 8 shown"
      index={14}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 10, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="name" {...AXIS} interval={0} tickFormatter={(n) => truncate(n, 10)} />
          <YAxis {...AXIS} width={48} unit="%" domain={[0, 'auto']} />
          <Tooltip
            content={<DataTooltip rows={[{ key: 'returnRate', label: 'Return rate', fmt: formatPercent, color: C.loss }, { key: 'returned', label: 'Returned', fmt: (n) => `${n} returned`, color: C.pipeline }, { key: 'delivered', label: 'Delivered', fmt: (n) => `${n} delivered`, color: C.profit }]} />}
            cursor={{ fill: C.track }}
          />
          <Bar dataKey="returnRate" name="Return rate" radius={[5, 5, 0, 0]} maxBarSize={34} animationDuration={motion ? 800 : 0} animationEasing="ease-out">
            {data.map((d) => (
              <Cell key={d.name} fill={d.returnRate >= 20 ? C.loss : d.returnRate >= 10 ? C.pipeline : C.cost} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}

// Bars = per-product revenue, line = running share of total. If the cumulative
// curve is already past 80% after two or three bars, the business leans on a
// handful of SKUs and the tail is dead weight.
const ABC_COLORS = { A: C.sales, B: '#477A63', C: C.cost }
export function ParetoChart() {
  const { products, filteredOrders, range } = useData()
  const data = useMemo(() => getPareto(filteredOrders, products, range), [filteredOrders, products, range])
  const motion = !useMotion()
  return (
    <ChartCard
      title="Revenue Concentration (Pareto)"
      subtitle="Bars = product revenue · line = running share of total"
      index={15}
      isEmpty={!data.length}
    >
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={C.grid} />
          <XAxis dataKey="name" {...AXIS} interval={0} tickFormatter={(n) => truncate(n, 9)} />
          <YAxis yAxisId="rev" {...AXIS} width={48} tickFormatter={formatCompact} />
          <YAxis yAxisId="cum" orientation="right" width={44} domain={[0, 100]} unit="%" {...AXIS} tick={{ ...AXIS.tick, fill: C.pipeline }} />
          <ReferenceLine yAxisId="cum" y={80} stroke={C.pipeline} strokeOpacity={0.45} strokeDasharray="4 4" />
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
          <Bar yAxisId="rev" dataKey="sales" name="Revenue" radius={[5, 5, 0, 0]} maxBarSize={34} animationDuration={motion ? 800 : 0} animationEasing="ease-out">
            {data.map((d) => (
              <Cell key={d.name} fill={ABC_COLORS[d.abc]} />
            ))}
          </Bar>
          <Line yAxisId="cum" type="monotone" dataKey="cumulativePct" name="Cumulative %" stroke={C.pipeline} strokeWidth={2} dot={{ r: 3, fill: C.pipeline }} animationDuration={motion ? 900 : 0} />
        </ComposedChart>
      </ResponsiveContainer>
    </ChartCard>
  )
}
