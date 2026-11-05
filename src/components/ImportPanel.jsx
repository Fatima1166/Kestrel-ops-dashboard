import { useMemo, useRef, useState } from 'react'
import { AlertTriangle, Check, Download, FileSpreadsheet, Loader2, Table2, Upload, X } from 'lucide-react'
import { Button, SegmentedControl, SlideOver } from './ui.jsx'
import { useData } from '../context/DataContext.jsx'
import { ENTITIES, REQUIRED_HINT, autoMap, buildImport, entityTemplate, parseTable } from '../utils/parse.js'
import { formatDate } from '../utils/format.js'

const SW = 1.75
const TABS = Object.entries(ENTITIES).map(([value, e]) => ({ value, label: e.label }))

const download = (text, name) => {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }))
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

// A short, human label for one imported payload, used in the preview list.
function previewLine(entity, item) {
  if (entity === 'product') return `${item.name} · cost ${item.costPrice} · sell ${item.sellingPrice} · stock ${item.stock}`
  if (entity === 'vendor') return `${item.name} · ${item.contact}${item.suppliedProductIds.length ? ` · ${item.suppliedProductIds.length} products` : ''}`
  return `${item.productId} ← ${item.vendorId} · ${item.quantity} × · ${item.status} · ${formatDate(item.date, 'dd MMM yyyy')}`
}

export default function ImportPanel({ onClose }) {
  const { products, vendors, dispatch, notify } = useData()
  const [entity, setEntity] = useState('product')
  const [file, setFile] = useState(null)
  const [table, setTable] = useState(null) // { headers, rows }
  const [map, setMap] = useState(null) // { field: headerIndex }
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [dragging, setDragging] = useState(false)
  const inputRef = useRef()

  // Changing what we import invalidates the parsed file — the expected columns differ.
  const pickEntity = (next) => {
    if (next === entity) return
    setEntity(next)
    setFile(null)
    setTable(null)
    setMap(null)
    setError('')
  }

  const handleFile = async (f) => {
    if (!f) return
    setError('')
    setTable(null)
    setMap(null)
    setFile(f)
    setBusy(true)
    try {
      const isPdf = f.type === 'application/pdf' || /\.pdf$/i.test(f.name)
      let parsed
      if (isPdf) {
        // pdfjs is large and only needed on demand, so it is pulled in here.
        const { pdfToTable } = await import('../utils/pdf.js')
        parsed = await pdfToTable(f)
      } else {
        parsed = parseTable(await f.text())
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
      setMap(autoMap(parsed.headers, entity))
    } catch (e) {
      setError(`Could not read the file: ${e?.message ?? e}`)
    } finally {
      setBusy(false)
    }
  }

  const result = useMemo(
    () => (table && map ? buildImport({ entity, headers: table.headers, rows: table.rows, map, products, vendors }) : null),
    [table, map, entity, products, vendors]
  )

  const commit = () => {
    if (!result?.items.length) return
    dispatch({ type: 'IMPORT', entity, payload: result.items })
    notify(`Imported ${result.items.length} ${ENTITIES[entity].label.toLowerCase()}`)
    onClose()
  }

  const refMissing = entity === 'order' && (!products.length || !vendors.length)
  const okCount = result?.items.length ?? 0
  const errCount = result?.errors.length ?? 0

  return (
    <SlideOver title="Import data" onClose={onClose}>
      <div className="flex-1 space-y-5 overflow-y-auto p-5">
        <SegmentedControl options={TABS} value={entity} onChange={pickEntity} className="w-full justify-between" />

        <p className="text-xs text-mute">
          Needs columns: <span className="font-medium text-ink2">{REQUIRED_HINT(entity)}</span>. Product and vendor names/IDs are matched against what is already
          in the dashboard.
        </p>

        <div
          onDragOver={(e) => { e.preventDefault(); setDragging(true) }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => { e.preventDefault(); setDragging(false); handleFile(e.dataTransfer.files?.[0]) }}
          className={`rounded-xl border-2 border-dashed p-6 text-center transition-colors ${dragging ? 'border-accent bg-accent-soft/40' : 'border-strong bg-subtle/50'}`}
        >
          <input ref={inputRef} type="file" accept=".csv,.tsv,.txt,.pdf" className="hidden" onChange={(e) => handleFile(e.target.files?.[0])} />
          <div className="flex flex-col items-center gap-2">
            <span className="grid h-11 w-11 place-items-center rounded-full bg-card text-accent ring-1 ring-line">
              {busy ? <Loader2 size={20} strokeWidth={SW} className="animate-spin" /> : <Upload size={20} strokeWidth={SW} />}
            </span>
            <p className="text-sm font-medium text-ink">{busy ? 'Reading file…' : file ? file.name : 'Drop a CSV or PDF here'}</p>
            <p className="text-xs text-mute">Products · Vendors · Orders — one file at a time</p>
            <div className="mt-1 flex flex-wrap items-center justify-center gap-2">
              <Button variant="outline" onClick={() => inputRef.current?.click()}>
                <FileSpreadsheet size={16} strokeWidth={SW} />Choose file
              </Button>
              <Button variant="ghost" onClick={() => download(entityTemplate(entity), `${entity}-template.csv`)}>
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

        {table && map && (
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
                  {errCount > 0 && <span className="inline-flex items-center gap-1.5 font-semibold text-badTx"><X size={14} strokeWidth={2.25} />{errCount} skipped</span>}
                </div>

                {okCount > 0 && (
                  <ul className="mb-3 max-h-40 space-y-1 overflow-y-auto rounded-lg border border-line bg-subtle/40 p-2">
                    {result.items.slice(0, 8).map((item, i) => {
                      // imported payloads carry no id yet, and the list never reorders
                      // eslint-disable-next-line react/no-array-index-key
                      return <li key={`it-${i}`} className="truncate px-1.5 py-0.5 text-[11px] text-ink2">{previewLine(entity, item)}</li>
                    })}
                    {okCount > 8 && <li className="px-1.5 py-0.5 text-[11px] text-mute">…and {okCount - 8} more</li>}
                  </ul>
                )}

                {errCount > 0 && (
                  <ul className="space-y-1 rounded-lg bg-badBg/60 p-2 text-[11px] text-badTx">
                    {result.errors.slice(0, 6).map((e) => (
                      <li key={`err-${e.line}`} className="flex gap-2">
                        <span className="w-14 shrink-0 font-semibold">{e.line === 0 ? 'setup' : `line ${e.line}`}</span>
                        <span className="min-w-0 flex-1">{e.reason}</span>
                      </li>
                    ))}
                    {errCount > 6 && <li className="pl-16 text-mute">…and {errCount - 6} more</li>}
                  </ul>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="flex justify-end gap-2 border-t border-line bg-subtle/60 px-5 py-4">
        <Button variant="outline" onClick={onClose}>Cancel</Button>
        <Button onClick={commit} disabled={!okCount}>
          <Upload size={16} strokeWidth={SW} />Import {okCount || ''} {ENTITIES[entity].label.toLowerCase()}
        </Button>
      </div>
    </SlideOver>
  )
}
