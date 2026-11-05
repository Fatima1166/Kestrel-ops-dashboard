import { useEffect, useMemo, useRef, useState } from 'react'
import { ChevronDown, ChevronUp, ChevronsUpDown, Inbox, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useNavigate } from 'react-router-dom'

const cx = (...c) => c.filter(Boolean).join(' ')
const SW = 1.75

export const Card = ({ className, children, hover = false, style }) => (
  <div style={style} className={cx('card-shell rounded-xl border border-line bg-card shadow-card', hover && 'card-hover', className)}>{children}</div>
)

const VARIANTS = {
  primary: 'border-transparent bg-accent text-white shadow-[0_4px_12px_-5px_rgba(145,66,31,0.55)] hover:bg-accent-dark hover:shadow-[0_7px_18px_-6px_rgba(145,66,31,0.6)]',
  outline: 'border-line bg-card text-ink2 hover:border-strong hover:bg-hover hover:text-ink',
  ghost: 'border-transparent bg-transparent text-ink2 hover:bg-hover hover:text-ink',
}
export const Button = ({ variant = 'primary', className, children, ...p }) => (
  <button
    type="button"
    className={cx(
      'inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-[13px] font-medium',
      'transition-all duration-200 ease-out active:translate-y-px',
      'disabled:cursor-not-allowed disabled:opacity-40 disabled:active:translate-y-0 disabled:shadow-none',
      VARIANTS[variant],
      className
    )}
    {...p}
  >
    {children}
  </button>
)

const TONES = {
  ok: 'bg-okBg text-okTx',
  bad: 'bg-badBg text-badTx',
  warn: 'bg-warnBg text-warnTx',
  info: 'bg-infoBg text-infoTx',
}
export const Badge = ({ tone, children }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-full px-2 py-[3px] text-[11px] font-medium ring-1 ring-inset ring-black/[0.04]', TONES[tone])}>
    {children}
  </span>
)

const fieldCls =
  'w-full rounded-lg border border-line bg-card px-3 py-2 text-sm text-ink shadow-[inset_0_1px_2px_rgba(75,48,29,0.05)] transition hover:border-strong focus:border-accent focus:outline-none focus:ring-[3px] focus:ring-accent/15 placeholder:text-mute'
export { fieldCls }
export const PlainInput = ({ className, ...p }) => <input className={cx(fieldCls, className)} {...p} />
// `required` marks the label only — the page's validate() is what stops a save.
// `hint` is the one line that says what a loose field like "Contact" is supposed to
// hold, instead of making someone trigger an error to find it out.
export function Field({ id, label, error, required, hint, children }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink2">
        {label}
        {required && <span className="ml-1 font-semibold text-bad" title="Required">*</span>}
      </label>
      {children}
      {hint && !error && <p className="mt-1.5 text-[11px] text-mute">{hint}</p>}
      {error && <p className="mt-1.5 text-xs text-bad">{error}</p>}
    </div>
  )
}
export const Input = ({ id, label, error, required, hint, ...p }) => (
  <Field id={id} label={label} error={error} required={required} hint={hint}><input id={id} className={fieldCls} {...p} /></Field>
)
export const Select = ({ id, label, error, required, hint, options, placeholder, ...p }) => (
  <Field id={id} label={label} error={error} required={required} hint={hint}>
    <select id={id} className={fieldCls} {...p}>
      {placeholder !== undefined && <option value="">{placeholder}</option>}
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  </Field>
)

export function SegmentedControl({ options, value, onChange, className }) {
  return (
    <div className={cx('inline-flex gap-1 rounded-lg border border-line bg-subtle p-1 shadow-inset', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'rounded-md px-3 py-1.5 text-xs font-medium transition-all duration-200 ease-out',
            value === o.value ? 'bg-card text-accent shadow-card ring-1 ring-line' : 'text-ink2 hover:text-ink'
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon: Icon = Inbox, title = 'No data yet', text = 'Add your first order to see insights.', action = true }) {
  const navigate = useNavigate()
  return (
    <div className="flex h-full flex-col items-center justify-center rounded-xl border border-dashed border-strong bg-subtle/60 px-6 py-10 text-center">
      <span className="mb-3 grid h-12 w-12 place-items-center rounded-full bg-card text-mute ring-1 ring-line">
        <Icon size={22} strokeWidth={SW} />
      </span>
      <p className="text-sm font-medium text-ink">{title}</p>
      <p className="mb-4 mt-1 text-xs text-mute">{text}</p>
      {action && (
        <Button onClick={() => navigate('/orders?new=1')}><Plus size={16} strokeWidth={SW} />Add Order</Button>
      )}
    </div>
  )
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <div className="rise mb-5 flex flex-wrap items-center justify-between gap-3" style={{ '--i': 0 }}>
      <div>
        <h1 className="text-[22px] font-semibold tracking-[-0.02em] text-ink">{title}</h1>
        <p className="mt-0.5 text-[13px] text-mute">{subtitle}</p>
      </div>
      {children}
    </div>
  )
}

// Shown while a lazily imported route chunk is downloading.
const SKELETON_KPIS = Array.from({ length: 5 }, (_, i) => `skeleton-kpi-${i}`)
const SKELETON_CARDS = Array.from({ length: 2 }, (_, i) => `skeleton-card-${i}`)

export function PageSkeleton() {
  return (
    <div className="page-in space-y-4" aria-busy="true" role="status">
      <p className="sr-only">Loading page…</p>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {SKELETON_KPIS.map((k) => (
          <div key={k} className="shimmer h-32 rounded-xl border border-line bg-subtle" />
        ))}
      </div>
      <div className="shimmer h-[330px] rounded-xl border border-line bg-subtle" />
      <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
        {SKELETON_CARDS.map((k) => (
          <div key={k} className="shimmer h-[350px] rounded-xl border border-line bg-subtle" />
        ))}
      </div>
    </div>
  )
}

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Modal side panel: Escape closes, Tab is trapped inside the panel, focus moves
// in on open and back to the trigger on close, and the page behind stops scrolling.
export function SlideOver({ title, onClose, children }) {
  const panelRef = useRef(null)
  const closeRef = useRef(onClose)

  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])

  useEffect(() => {
    const panel = panelRef.current
    const previouslyFocused = document.activeElement
    const items = () => Array.from(panel.querySelectorAll(FOCUSABLE)).filter((el) => el.offsetParent !== null)
    items()[0]?.focus()

    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        closeRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const list = items()
      if (!list.length) return
      const first = list[0]
      const last = list[list.length - 1]
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault()
        last.focus()
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown, true)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.body.style.overflow = previousOverflow
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.focus()
    }
  }, [])

  return (
    <div className="no-print fixed inset-0 z-40">
      <div className="anim-fade absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={() => closeRef.current()} />
      <aside
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="anim-slide absolute right-0 top-0 flex h-full w-full max-w-[420px] flex-col overflow-hidden rounded-l-2xl border-l border-line bg-card shadow-lift"
      >
        <div className="flex items-center justify-between border-b border-line px-5 py-4">
          <h2 className="text-[15px] font-semibold tracking-[-0.01em] text-ink">{title}</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid h-8 w-8 place-items-center rounded-lg text-mute transition-colors hover:bg-hover hover:text-ink"
          >
            <X size={18} strokeWidth={SW} />
          </button>
        </div>
        {children}
      </aside>
    </div>
  )
}

// fields: [{ name, label, type: text|number|date|select|multi, options? }]
export function FormPanel({ title, submitLabel, fields, initial, validate, onSubmit, onClose }) {
  const [values, setValues] = useState(initial)
  const [touched, setTouched] = useState({})
  const errors = validate(values)
  const set = (name, v) => setValues((s) => ({ ...s, [name]: v }))
  const submit = (e) => {
    e.preventDefault()
    if (Object.keys(errors).length) return setTouched(Object.fromEntries(fields.map((f) => [f.name, true])))
    onSubmit(values)
  }
  return (
    <SlideOver title={title} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex min-h-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5">
          {fields.map((f) => {
            const id = `f-${f.name}`
            const error = touched[f.name] ? errors[f.name] : undefined
            const blur = () => setTouched((t) => ({ ...t, [f.name]: true }))
            if (f.type === 'select')
              return <Select key={f.name} id={id} label={f.label} error={error} required={f.required} hint={f.hint} options={f.options} placeholder={f.placeholder ?? 'Select…'} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} onBlur={blur} {...(f.props ?? {})} />
            if (f.type === 'multi') {
              const chosen = values[f.name] ?? []
              // the count is the only way to see what is ticked once the box is scrolled
              const count = f.options.length ? `${chosen.length} of ${f.options.length} selected` : null
              const hint = [f.hint, count].filter(Boolean).join(' · ') || undefined
              return (
                <Field
                  key={f.name}
                  id={id}
                  label={f.label}
                  error={error}
                  required={f.required}
                  hint={hint}
                >
                  <div id={id} className="max-h-48 space-y-1 overflow-y-auto rounded-lg border border-line bg-subtle/50 p-2">
                    {f.options.length ? f.options.map((o) => (
                      <label key={o.value} className="flex cursor-pointer items-center gap-2 rounded-md px-1.5 py-1 text-sm text-ink transition-colors hover:bg-card">
                        <input
                          type="checkbox"
                          className="h-4 w-4 rounded border-strong accent-accent"
                          checked={chosen.includes(o.value)}
                          onChange={(e) => set(f.name, e.target.checked ? [...chosen, o.value] : chosen.filter((x) => x !== o.value))}
                        />
                        {o.label}
                      </label>
                    )) : (
                      // an empty checkbox list under a label just reads as a broken field
                      <p className="px-1.5 py-2 text-xs text-mute">Nothing to pick yet — add products first.</p>
                    )}
                  </div>
                </Field>
              )
            }
            return <Input key={f.name} id={id} label={f.label} error={error} required={f.required} hint={f.hint} type={f.type || 'text'} min={f.type === 'number' ? 0 : undefined} value={values[f.name]} onChange={(e) => set(f.name, e.target.value)} onBlur={blur} {...(f.props ?? {})} />
          })}
        </div>
        <div className="flex justify-end gap-2 border-t border-line bg-subtle/60 px-5 py-4">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button type="submit">{submitLabel}</Button>
        </div>
      </form>
    </SlideOver>
  )
}

// sort: { key, dir } | null. Rows are returned sorted; `sort: false` columns are skipped.
export function sortRows(rows, columns, sort) {
  if (!sort) return rows
  const col = columns.find((c) => c.key === sort.key)
  if (!col || col.sort === false) return rows
  const val = typeof col.sort === 'function' ? col.sort : (r) => r[col.key]
  return [...rows].sort((a, b) => {
    const x = val(a)
    const y = val(b)
    return (x > y ? 1 : x < y ? -1 : 0) * (sort.dir === 'asc' ? 1 : -1)
  })
}

// Pass `sort` + `onToggleSort` to drive sorting from outside (DataTable does this
// so sorting applies to every row, not just the visible page).
export function Table({ columns, rows, empty, sort, onToggleSort }) {
  const [internal, setInternal] = useState(null)
  const active = onToggleSort ? sort : internal
  const toggle = (key) => {
    const next = active?.key === key ? { key, dir: active.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'asc' }
    if (onToggleSort) onToggleSort(next)
    else setInternal(next)
  }
  const sorted = useMemo(
    () => (onToggleSort ? rows : sortRows(rows, columns, internal)),
    [rows, columns, internal, onToggleSort]
  )

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-line bg-subtle">
            {columns.map((c) => (
              <th
                key={c.key}
                aria-sort={active?.key === c.key ? (active.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                className={cx('whitespace-nowrap px-3 py-3 text-[11px] font-semibold uppercase tracking-[0.06em] text-ink2', c.right ? 'text-right' : 'text-left')}
              >
                {c.sort === false ? c.label : (
                  <button
                    type="button"
                    onClick={() => toggle(c.key)}
                    className={cx(
                      'group inline-flex items-center gap-1 uppercase transition-colors hover:text-accent',
                      active?.key === c.key && 'text-accent',
                      c.right && 'flex-row-reverse'
                    )}
                  >
                    {c.label}
                    {active?.key === c.key
                      ? active.dir === 'asc'
                        ? <ChevronUp size={13} strokeWidth={SW} />
                        : <ChevronDown size={13} strokeWidth={SW} />
                      : <ChevronsUpDown size={12} strokeWidth={SW} className="opacity-0 transition-opacity duration-200 group-hover:opacity-50" />}
                  </button>
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((r) => (
            <tr key={r.id ?? r.label} className="border-b border-line/70 text-ink transition-colors duration-150 last:border-b-0 hover:bg-accent-soft/50">
              {columns.map((c) => (
                <td key={c.key} className={cx('px-3 py-3 align-middle', c.right && 'text-right')}>{c.render ? c.render(r) : r[c.key]}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <p className="p-8 text-center text-[13px] text-mute">{empty}</p>}
    </div>
  )
}

export const RowActions = ({ onEdit, onDelete }) => (
  <div className="flex items-center gap-1">
    <button
      type="button"
      aria-label="Edit"
      onClick={onEdit}
      className="grid h-8 w-8 place-items-center rounded-lg text-mute transition-colors duration-150 hover:bg-accent-soft hover:text-accent"
    >
      <Pencil size={15} strokeWidth={SW} />
    </button>
    <button
      type="button"
      aria-label="Delete"
      onClick={onDelete}
      className="grid h-8 w-8 place-items-center rounded-lg text-mute transition-colors duration-150 hover:bg-badBg hover:text-bad"
    >
      <Trash2 size={15} strokeWidth={SW} />
    </button>
  </div>
)

export const ACTIONS_COL = { key: 'actions', label: 'Actions', sort: false }
