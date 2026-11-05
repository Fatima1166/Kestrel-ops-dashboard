# Acme Co. — Operations Dashboard

A single-page operations dashboard for a small e-commerce team: sales and profit KPIs,
an inventory-aware order book, vendor performance, and exportable reports — all running
client-side on seeded demo data.

Built with **React 18 + Vite + Tailwind CSS + Recharts**. No backend required to run it.

---

## Features

| Page | What it does |
| --- | --- |
| **Dashboard** | Five KPI cards with period-over-period deltas and live sparklines, a unit-economics strip (AOV, net margin, return rate, sell-through), daily sales/cost/net-profit trend, profit-vs-loss by product, vendor revenue share, order status split, top products. One period control (7 / 30 / 90 days) drives the whole page, and every figure is recalculated live. |
| **Orders** | Full order book with search, status / vendor / product filters, sortable columns and pagination. Create, edit and delete orders; deletes are undoable from the toast. |
| **Products** | Catalogue with margin badges, low / out-of-stock flags, search and stock-level filter. Stock moves automatically as orders change status. |
| **Vendors** | Vendor list with contact, catalogue size, order count and all-time delivered revenue. |
| **Reports** | Date-range + vendor + product filters, five report types (daily, weekly, monthly, product-wise, vendor-wise), summary cards, CSV export and a print stylesheet for PDF. |

Everything persists to `localStorage` and syncs across tabs, so edits survive a refresh
and other open windows update without a reload. **Reset demo data** in the top bar puts
the seeded dataset back.

---

## Metric definitions

The numbers are deliberately conservative — one definition, used everywhere
(`src/utils/chartData.js` → `summarize`, assembled live by
`src/utils/metrics.js` → `liveMetrics`):

| Metric | Rule |
| --- | --- |
| **Total Sales** | Delivered orders only (`quantity × sellingPrice`). |
| **Pending Pipeline** | Booked-but-unshipped revenue. Kept out of Sales, and out of profit until it ships. |
| **Cost** | COGS of delivered orders. |
| **Net Profit** | Delivered profit − COGS of returned orders. |
| **Total Loss** | COGS of returned orders + any negative-margin shortfall. |
| **Stock** | `delivered` removes units, `returned` puts them back, `pending` does not touch stock. |
| **Avg Order Value** | Delivered sales ÷ delivered orders in the window. |
| **Net Margin** | Net profit ÷ delivered sales (percentage points vs the previous window). |
| **Return Rate** | Returned orders ÷ all orders in the window. |
| **Sell-Through** | Units shipped in the window ÷ (units shipped + units still in stock). |

Returned goods go back into inventory but their cost is still written off — the loss
metric is intentionally pessimistic about resale.

---

## Getting started

Requires **Node 18+**.

```bash
npm install
npm run dev          # http://localhost:5173
```

### Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload. |
| `npm run build` | Production build into `dist/`. |
| `npm run preview` | Serve the built output locally. |
| `npm run lint` | ESLint (flat config, React + react-hooks rules). |
| `npm test` | Vitest run once (`npm run test:watch` for watch mode). |
| `npm run check` | Lint + test + build — the pre-push gate. |

---

## Project structure

```
src/
  components/   Layout, Charts, ui.jsx (buttons, tables, form panel, slide-over),
                DataTable (search + filters + pagination), DateRangeFilter
  context/      DataContext — one reducer for products/vendors/orders, stock effects,
                undo snapshots, toasts, the live clock and cross-tab sync
  data/         mockData.js — deterministic 200-day seed (fixed PRNG)
  hooks/        useNow — the ticking clock behind every live figure
  pages/        Dashboard, Products, Vendors, Orders, Reports (lazy-loaded per route)
  utils/        metrics (live assembly), chartData (definitions), inventory (stock
                rules), format, csv, storage
```

State lives in one `useReducer` store behind a context provider. Reducers stay pure: ids
are derived from the current list, and every order mutation replays its inventory effect
so products and orders can never drift apart.

### Live recalculation

- `src/hooks/useNow.js` provides a ticking clock (15s in the store, 1s in the header).
  Nothing captures "now" at mount, so the 7/30/90-day window rolls over at midnight on
  its own and the *today so far* bar grows during the day.
- `src/utils/metrics.js#liveMetrics` makes **one pass** over the orders and returns the
  current window, the previous window, today, the daily trend buckets and the derived
  rates. Every card, sparkline and chart reads from that object, so two widgets can
  never show different numbers for the same definition.
- Memoisation is keyed on a midday *day anchor* rather than the raw clock: the tick
  refreshes the labels without re-filtering ~550 orders or replaying chart animations
  every 15 seconds.
- Any add / edit / delete / undo recalculates immediately, and `storage` events keep
  other tabs in sync (last write wins).

### Data & persistence

- `src/data/mockData.js` generates ~550 orders over 200 days from a seeded PRNG, so
  charts look the same on every reload (stable for screenshots and demos).
- `src/utils/storage.js` writes `{ version, savedAt, state }` to `localStorage`. Bump
  `VERSION` whenever the state shape changes — mismatched snapshots are discarded
  instead of loaded.
- Swapping in a real API means replacing `mockData.js`, the reducer calls in
  `DataContext` and — for a true server feed — the `useNow` tick with a subscription /
  polling callback that dispatches into the same reducer; no page component reads the
  data source directly.

---

## Accessibility

Keyboard and screen-reader support is built into the shared components:

- Skip-to-content link; labelled nav; accessible names on every icon-only button.
- `aria-sort` on table headers, with sorting applied to the full data set, not one page.
- Slide-over form is a real modal: focus moves in, Tab is trapped, Escape closes,
  focus returns to the trigger, and the background stops scrolling.
- `role="status"` toast (announces save / delete / undo results), `aria-busy` skeletons,
  and animations respect `prefers-reduced-motion`.

---

## Testing

Vitest covers the pure logic that the UI trusts: metric definitions, trend bucketing,
grouping and sorting (`src/utils/chartData.test.js`), the live window / derived-rate
assembly with a fixed clock (`src/utils/metrics.test.js`) and the inventory rules
(`src/utils/inventory.test.js`). The UI is thin enough over those helpers that unit
tests on the utilities catch most regressions; component tests would need `jsdom`
(`npm i -D jsdom @testing-library/react`) if you want them.

---

## Known limitations

- Demo data only — no auth, no server, one browser profile per dataset.
- `mockData` prices are in PKR and formatting is hardcoded to `Rs` (single currency).
- "Realtime" means live recalculation and last-write-wins tab sync in one browser, not a
  server push: two devices editing at the same time would still overwrite each other.
- The seed is regenerated at app start, so a persisted snapshot keeps its own dates.

## Roadmap

Real API layer, per-user preferences (currency, week start), chart drill-downs,
component-level tests, and a CI workflow running `npm run check`.

---

## License

MIT — see [LICENSE](LICENSE).
