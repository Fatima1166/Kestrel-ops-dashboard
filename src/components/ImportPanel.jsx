import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Download, FileSpreadsheet, Loader2, Table2, Upload, X } from 'lucide-react'
import { Button, SegmentedControl, SlideOver } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { ENTITIES, REQUIRED_HINT, autoMap, buildCombined, buildImport, combinedTemplate, entityTemplate, parseTable, toMatrix } from '../utils/parse.js'
import { formatDate } from '../utils/format.js'

const SW = 1.75
// The one-file path comes first: it fills all three pages from a single upload.
const ALL = 'all'
const TABS = [{ value: ALL, label: 'All-in-one' }, ...Object.entries(ENTITIES).map(([value, e]) => ({ value, label: e.label }))]

const download = (text, name) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

// A short, human label for one imported payload, used in the preview list.
const nameOf = (list, id) => list.find((x) => x.id === id)?.name ?? id

function previewLine(entity, item, lists) {
  if (entity === 'product') return `${item.name} · cost ${item.costPrice} · sell ${item.sellingPrice} · stock ${item.stock}`
  if (entity === 'vendor') return `${item.name} · ${item.contact}${item.suppliedProductIds.length ? ` · ${item.suppliedProductIds.length} products` : ''}`
  const product = lists ? nameOf(lists.products, item.productId) : item.productId
  const vendor = lists ? nameOf(lists.vendors, item.vendorId) : item.vendorId
  return `${product} ← ${vendor} · ${item.quantity} × · ${item.status} · ${formatDate(item.date, 'dd MMM yyyy')}`
}

// Same label for the combined preview, where vendors and orders still hold names.
function combinedLine(entity, item) {
  if (entity === 'vendor') return `${item.name} · ${item.contact}${item.suppliedNames.length ? ` · ${item.suppliedNames.length} products` : ''}`
  if (entity === 'order') return `${item.productName} ← ${item.vendorName} · ${item.quantity} × · ${item.status} · ${formatDate(item.date, 'dd MMM yyyy')}`
  return previewLine(entity, item)
}

// Errors and warnings share a shape: a line reference and a reason.
function IssueList({ items, kind }) {
  const tone = kind === 'warn' ? 'bg-warnBg/60 text-warnTx' : 'bg-badBg/60 text-badTx'
  const shown = items.slice(0, 6)
  return (
    <ul className={`space-y-1 rounded-lg p-2 text-[11px] ${tone}`}>
      {shown.map((e) => (
        <li key={`iss-${kind}-${e.entity ?? ''}-${e.line}-${e.reason}`} className="flex gap-2">
          <span className="w-14 shrink-0 font-semibold">{e.line === 0 ? 'setup' : `line ${e.line}`}</span>
          <span className="min-w-0 flex-1">{e.reason}</span>
        </li>
      ))}
      {items.length > 6 && <li className="pl-16 text-mute">…and {items.length - 6} more</li>}
    </ul>
  )
}

export default function ImportPanel({ onClose }) {
  const { products, vendors, dispatch, notify } = useData()
  const [entity, setEntity] = useState(ALL)
  const [file, setFile] = useState(null)
  const [table, setTable] = useState(null) // { headers, rows }
  const [matrix, setMatrix] = useState(null) // raw rows, kept for the all-in-one split
  const [map, setMap] = useState(null) // { field: headerIndex }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef()

  const isAll = entity === ALL

  // Changing what we import invalidates the parsed file — the expected columns differ.
  const pickEntity = (next) => {
    if (next === entity) return
    setEntity(next)
    setFile(null)
    setTable(null)
    setMatrix(null)
    setMap(null)
    setError('')
  }

  const handleFile = async (f) => {
    if (!f) return
    setError('')
    setTable(null)
    setMatrix(null)
    setMap(null)
    setFile(f)
    setBusy(true)
    try {
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
      let parsed
      let raw
      if (isPdf) {
        // pdfjs is large and only needed on demand, so it is pulled in here.
        const { pdfToTable } = await import('../utils/pdf.js')
        parsed = await pdfToTable(f)
        raw = [parsed.headers, ...parsed.rows]
      } else {
        const text = await f.text()
        parsed = parseTable(text)
        raw = toMatrix(text)
      }
      if (!parsed.headers.length) {
        setError('No readable rows found. For PDFs, only simple aligned tables extract cleanly — try a CSV export.')
        setBusy(false)
        return
      }
      if (!parsed.rows.length) {
        setError('The file has a header but no data rows.')
        setBusy(false)
        return
      }
      setTable(parsed)
      setMatrix(raw)
      // The all-in-one path detects columns per section, so there is nothing to map.
      if (!isAll) setMap(autoMap(parsed.headers, entity))
    } catch (e) {
      setError(`Could not read the file: ${e?.message ?? e}`)
    } finally {
      setBusy(false)
    }
  }

  const result = useMemo(
    () => (table && map && !isAll ? buildImport({ entity, rows: table.rows, map, products, vendors }) : null),
    [table, map, entity, isAll, products, vendors]
  )
  const combined = useMemo(
    () => (matrix && isAll ? buildCombined({ matrix, products, vendors }) : null),
    [matrix, isAll, products, vendors]
  )

  const counts = isAll
    ? { product: combined?.products.length ?? 0, vendor: combined?.vendors.length ?? 0, order: combined?.orders.length ?? 0 }
    : { product: 0, vendor: 0, order: 0 }
  const okCount = isAll ? counts.product + counts.vendor + counts.order : result?.items.length ?? 0
  const errors = (isAll ? combined?.errors : result?.errors) ?? []
  const warnings = (isAll ? combined?.warnings : result?.warnings) ?? []
  const errCount = errors.length
  const warnCount = warnings.length
  const skippedCount = isAll ? Object.values(combined?.skipped ?? {}).reduce((a, n) => a + n, 0) : 0

  const commit = () => {
    if (!okCount) return
    if (isAll) {
      dispatch({ type: 'IMPORT_ALL', payload: { products: combined.products, vendors: combined.vendors, orders: combined.orders } })
      const parts = Object.entries(counts).filter(([, n]) => n).map(([e, n]) => `${n} ${ENTITIES[e].label.toLowerCase()}`)
      notify(`Imported ${parts.join(', ')}`)
    } else {
      dispatch({ type: 'IMPORT', entity, payload: result.items })
      notify(`Imported ${result.items.length} ${ENTITIES[entity].label.toLowerCase()}`)
    }
    onClose()
  }

  const refMissing = entity === 'order' && (!products.length || !vendors.length)
  const listFor = (e) => (e === 'product' ? combined.products : e === 'vendor' ? combined.vendors : combined.orders)
  const preview = combined
    ? combined.sections.flatMap((s) => listFor(s.entity).slice(0, 4).map((item) => ({ key: s.entity, entity: s.entity, item })))
    : []

  return (
    <SlideOver title="Import data" onClose={onClose}>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <SegmentedControl options={TABS} value={entity} onChange={pickEntity} className="w-full justify-between" />

        <p className="text-xs text-mute">
          {isAll ? (
            <>
              One file with a <span className="font-medium text-ink2">Products</span>, <span className="font-medium text-ink2">Vendors</span> and{' '}
              <span className="font-medium text-ink2">Orders</span> block — each captioned, headed and separated by a blank line. Sections load in the right
              order whatever their arrangement, and names already in the dashboard are reused instead of duplicated.
            </>
          ) : (
            <>
              Needs columns: <span className="font-medium text-ink2">{REQUIRED_HINT(entity)}</span>. Product and vendor names/IDs are matched against what is
              already in the dashboard.
            </>
          )}
        </p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]) }}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${dragging ? 'border-accent bg-accent-soft/40' : 'border-strong bg-subtle/50'}`}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".csv,.tsv,.txt,.pdf"
            className="hidden"
            onChange={(e) => {
              handleFile(e.target.files?.[0])
              // Clear value so re-selecting an edited version of the same file still fires onChange.
              e.target.value = ''
            }}
          />
          <div className="flex flex-col items-center gap-2">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-card text-accent ring-1 ring-line">
              {busy ? <Loader2 size={20} strokeWidth={SW} className="animate-spin" /> : <Upload size={20} strokeWidth={SW} />}
            </span>
            <p className="text-sm font-medium text-ink">{busy ? 'Reading file…' : file ? file.name : 'Drop a CSV or PDF here'}</p>
            <p className="text-xs text-mute">{isAll ? 'Everything from a single file' : 'Products · Vendors · Orders — one file at a time'}</p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" onClick={() => inputRef.current?.click()}>
                <FileSpreadsheet size={16} strokeWidth={SW} />Choose file
              </Button>
              <Button
                variant="ghost"
                onClick={() => download(isAll ? combinedTemplate() : entityTemplate(entity), isAll ? 'all-in-one-template.csv' : `${entity}-template.csv`)}
              >
                <Download size={16} strokeWidth={SW} />Download template
              </Button>
            </div>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2 rounded-lg bg-badBg px-3 py-2.5 text-xs text-badTx">
            <AlertTriangle size={15} strokeWidth={SW} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {refMissing && !error && (
          <div className="flex items-start gap-2 rounded-lg bg-warnBg px-3 py-2.5 text-xs text-warnTx">
            <AlertTriangle size={15} strokeWidth={SW} className="mt-0.5 shrink-0" />
            <span>
              Orders reference products and vendors that must already exist. Import {!products.length ? 'products' : 'vendors'} first, then re-try orders.
            </span>
          </div>
        )}

        {table && map && !isAll && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-mute">
                <Table2 size={13} strokeWidth={SW} />Map columns
              </p>
              <div className="space-y-2">
                {ENTITIES[entity].fields.map((f) => (
                  <label key={f.name} className="flex items-center gap-2 text-xs">
                    <span className="w-40 shrink-0 text-ink2">
                      {f.label}
                      {f.required && <span className="text-bad"> *</span>}
                    </span>
                    <select
                      className="flex-1 rounded-lg border border-line bg-card px-2 py-1.5 text-xs text-ink focus:border-accent focus:outline-none"
                      value={map[f.name]}
                      onChange={(e) => setMap((m) => ({ ...m, [f.name]: Number(e.target.value) }))}
                    >
                      <option value={-1}>— not mapped —</option>
                      {table.headers.map((h, i) => {
                        // header labels can repeat, so the column index is the only stable key
                        // eslint-disable-next-line react/no-array-index-key
                        return <option key={`h-${i}`} value={i}>{h || `Column ${i + 1}`}</option>
                      })}
                    </select>
                  </label>
                ))}
              </div>
            </div>

            {result && (
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-okTx"><Check size={14} strokeWidth={2.25} />{okCount} ready</span>
                  {warnCount > 0 && <span className="inline-flex items-center gap-1.5 font-semibold text-warnTx"><AlertTriangle size={14} strokeWidth={2.25} />{warnCount} worth a look</span>}
                  {errCount > 0 && <span className="inline-flex items-center gap-1.5 font-semibold text-badTx"><X size={14} strokeWidth={2.25} />{errCount} skipped</span>}
                </div>

                {okCount > 0 && (
                  <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-line bg-subtle/40 p-2">
                    {result.items.slice(0, 8).map((item, i) => {
                      // imported payloads carry no id yet, and the list never reorders
                      // eslint-disable-next-line react/no-array-index-key
                      return <li key={`it-${i}`} className="truncate px-1.5 py-0.5 text-[11px] text-ink2">{previewLine(entity, item, { products, vendors })}</li>
                    })}
                    {okCount > 8 && <li className="px-1.5 py-0.5 text-[11px] text-mute">…and {okCount - 8} more</li>}
                  </ul>
                )}

                {warnCount > 0 && <div className="mb-3"><IssueList items={warnings} kind="warn" /></div>}
                {errCount > 0 && <IssueList items={errors} kind="bad" />}
              </div>
            )}
          </div>
        )}

        {table && combined && (
          <div className="space-y-4">
            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-[0.06em] text-mute">
                <Table2 size={13} strokeWidth={SW} />Detected sections
              </p>
              {combined.sections.length ? (
                <ul className="space-y-1.5">
                  {combined.sections.map((s) => (
                    <li key={s.entity} className="flex items-center justify-between gap-2 rounded-lg border border-line bg-subtle/40 px-3 py-2 text-xs">
                      <span className="font-medium text-ink2">{ENTITIES[s.entity].label}</span>
                      <span className="text-mute">
                        {counts[s.entity]} to import
                        {combined.skipped[s.entity] > 0 && ` · ${combined.skipped[s.entity]} already in dashboard`}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-xs text-mute">No Products, Vendors or Orders table was recognised in this file.</p>
              )}
              <p className="mt-2 text-[11px] text-mute">Columns are matched automatically. Use a Products, Vendors or Orders tab to map them by hand.</p>
            </div>

            {okCount > 0 && (
              <div>
                <div className="mb-2 flex flex-wrap items-center gap-3 text-xs">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-okTx"><Check size={14} strokeWidth={2.25} />{okCount} ready</span>
                  {skippedCount > 0 && <span className="text-mute">{skippedCount} already in dashboard</span>}
                  {warnCount > 0 && <span className="inline-flex items-center gap-1.5 font-semibold text-warnTx"><AlertTriangle size={14} strokeWidth={2.25} />{warnCount} worth a look</span>}
                  {errCount > 0 && <span className="inline-flex items-center gap-1.5 font-semibold text-badTx"><X size={14} strokeWidth={2.25} />{errCount} skipped</span>}
                </div>
                <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-line bg-subtle/40 p-2">
                  {preview.slice(0, 8).map(({ key, entity: e, item }, i) => {
                    // payloads carry no id yet, and the list never reorders
                    // eslint-disable-next-line react/no-array-index-key
                    return <li key={`c-${key}-${i}`} className="truncate px-1.5 py-0.5 text-[11px] text-ink2">{combinedLine(e, item)}</li>
                  })}
                  {okCount > 8 && (
                    <li className="px-1.5 py-0.5 text-[11px] text-mute">…and {okCount - 8} more</li>
                  )}
                </ul>
              </div>
            )}

            {warnCount > 0 && <IssueList items={warnings} kind="warn" />}
            {errCount > 0 && <IssueList items={errors} kind="bad" />}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-line bg-subtle/60 px-5 py-4">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={commit} disabled={!okCount}>
          <Upload size={16} strokeWidth={SW} />
          {isAll ? `Import ${okCount || ''} rows` : `Import ${okCount || ''} ${ENTITIES[entity].label.toLowerCase()}`}
        </Button>
      </div>
    </SlideOver>
  )
}
