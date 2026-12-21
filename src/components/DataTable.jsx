import { useEffect, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Search, X } from 'lucide-react'
import { Button, Card, PlainInput, Select, Table, fieldCls, sortRows } from './ui.jsx'

const SIZES = [10, 25, 50, 100].map((n) => ({ value: n, label: `${n} / page` }))
const DEFAULT_FILTERS = {}
const cx = (...c) => c.filter(Boolean).join(' ')

/**
 * Table + search + dropdown filters + pagination.
 * Sorting is owned here and applied to the whole filtered set, so page 2 of a
 * sorted list is really the 2nd slice of the sorted rows.
 *
 * filters: [{ key, label, allLabel, options: [{value,label}], accessor? }]
 */
export default function DataTable({
  columns,
  rows,
  empty,
  searchKeys = [],
  searchPlaceholder = 'Search…',
  filters = [],
  initialPageSize = 10,
  initialQuery = '',
  initialFilters = DEFAULT_FILTERS,
}) {
  const [query, setQuery] = useState(initialQuery)
  const [filterValues, setFilterValues] = useState(initialFilters)
  const [sort, setSort] = useState(null)
  const [pageSize, setPageSize] = useState(initialPageSize)
  const [page, setPage] = useState(1)

  useEffect(() => { setQuery(initialQuery) }, [initialQuery])
  useEffect(() => { setFilterValues(initialFilters) }, [initialFilters])

  const prepared = useMemo(() => {
    const needle = query.trim().toLowerCase()
    let out = rows
    if (needle) out = out.filter((r) => searchKeys.some((k) => String(r[k] ?? '').toLowerCase().includes(needle)))
    for (const f of filters) {
      const v = filterValues[f.key]
      if (v) out = out.filter((r) => (f.accessor ? f.accessor(r) : r[f.key]) === v)
    }
    return sortRows(out, columns, sort)
  }, [rows, query, filterValues, sort, columns, filters, searchKeys])

  useEffect(() => { setPage(1) }, [query, filterValues, pageSize, sort])

  const total = prepared.length
  const totalPages = Math.max(1, Math.ceil(total / pageSize))
  const current = Math.min(page, totalPages)
  const from = total === 0 ? 0 : (current - 1) * pageSize + 1
  const to = Math.min(current * pageSize, total)
  const filtering = query.trim() !== '' || Object.values(filterValues).some(Boolean)

  const clearAll = () => {
    setQuery('')
    setFilterValues({})
  }
  const setFilter = (key) => (e) => setFilterValues((s) => ({ ...s, [key]: e.target.value }))

  return (
    <Card className="overflow-hidden">
      {(searchKeys.length > 0 || filters.length > 0) && (
        <div className="flex flex-wrap items-end gap-3 border-b border-line bg-subtle/50 p-4">
          {searchKeys.length > 0 && (
            <div className="relative w-full sm:w-64">
              <Search size={15} strokeWidth={1.75} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-mute" />
              <PlainInput
                className="pl-9"
                value={query}
                aria-label={searchPlaceholder}
                placeholder={searchPlaceholder}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
          )}
          {filters.map((f) => (
            <div key={f.key} className="w-full sm:w-44">
              <Select
                id={`dt-${f.key}`}
                label={f.label}
                placeholder={f.allLabel ?? `All ${String(f.label).toLowerCase()}`}
                value={filterValues[f.key] ?? ''}
                options={f.options}
                onChange={setFilter(f.key)}
              />
            </div>
          ))}
          {filtering && (
            <Button variant="outline" onClick={clearAll} className="mb-0">
              <X size={15} strokeWidth={1.75} />Clear
            </Button>
          )}
        </div>
      )}

      <Table
        columns={columns}
        rows={prepared.slice((current - 1) * pageSize, current * pageSize)}
        empty={filtering ? 'No rows match your search or filters.' : empty}
        sort={sort}
        onToggleSort={setSort}
      />

      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line bg-subtle/50 px-4 py-3">
          <p className="text-xs text-mute">
            Showing <span className={cx('font-semibold text-ink')}>{from}–{to}</span> of {total}
            {total !== rows.length && <span> (filtered from {rows.length})</span>}
          </p>
          <div className="flex items-center gap-2">
            <select
              aria-label="Rows per page"
              className={cx(fieldCls, 'w-[112px] py-1.5 text-xs')}
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              {SIZES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
            <Button variant="outline" className="px-2.5 py-1.5" disabled={current <= 1} onClick={() => setPage(current - 1)} aria-label="Previous page">
              <ChevronLeft size={15} strokeWidth={1.75} />
            </Button>
            <span className="min-w-[74px] text-center text-xs text-ink2">Page {current} / {totalPages}</span>
            <Button variant="outline" className="px-2.5 py-1.5" disabled={current >= totalPages} onClick={() => setPage(current + 1)} aria-label="Next page">
              <ChevronRight size={15} strokeWidth={1.75} />
            </Button>
          </div>
        </div>
      )}
    </Card>
  )
}
