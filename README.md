# Ledgerline — Operations Dashboard

A single-page operations dashboard for a small e-commerce team: sales and profit KPIs,
an inventory-aware order book, vendor performance, and exportable reports — all running
client-side on data you import.

Built with **React 18 + Vite + Tailwind CSS + Recharts**. No backend required to run it.

---

## Features

| Page | What it does |
| --- | --- |
| **Dashboard** | Five KPI cards with period-over-period deltas and live sparklines, a unit-economics strip (AOV, net margin, return rate, sell-through), a daily sales/cost/net-profit trend, profit-vs-loss by product, vendor revenue share, order status split and top products — plus four analytics charts: days of stock left, revenue concentration (Pareto with ABC classes), revenue vs margin bubble and return rate by product. One period control (7 / 30 / 90 days) drives the whole page, and every figure is recalculated live. |
| **Orders** | Full order book with search, status / vendor / product filters, sortable columns and pagination. Sales shows the unit price the order was booked at, so a later reprice never looks like a mistake. Create, edit and delete orders; deletes are undoable from the toast. |
| **Products** | Catalogue with margin badges, low / out-of-stock flags, search and stock-level filter. Stock moves automatically as orders change status. |
| **Vendors** | Vendor list with contact, catalogue size, order count and all-time delivered revenue. |
| **Reports** | Date-range + vendor + product filters, five report types (daily, weekly, monthly, product-wise, vendor-wise), summary cards, CSV export and a print stylesheet for PDF. |
| **Import** | Upload one CSV or PDF and the dashboard fills all three pages. Sections are detected from their columns, orders are matched to products and vendors by name, and anything already in the catalogue is reused instead of duplicated. |

Everything persists to `localStorage` and syncs across tabs, so edits survive a refresh
and other open windows update without a reload. The app starts empty — **Import data** in
the top bar is how the dashboard gets its first rows, and **Clear all data** puts it back.

---

## Metric definitions

The numbers are deliberately conservative — one definition, used everywhere
(`src/utils/chartData.js` → `summarize`, assembled live by
`src/utils/metrics.js` → `liveMetrics`):

| Metric | Rule |
| --- | --- |
| **Total Sales** | Delivered orders only (`quantity × the unit price recorded on the order`). |
| **Pending Pipeline** | Booked-but-unshipped revenue. Kept out of Sales, and out of profit until it ships. |
| **Cost** | COGS of delivered orders, at the recorded unit cost. |
| **Net Profit** | Delivered profit − COGS of returned orders. |
| **Total Loss** | COGS of returned orders + any negative-margin shortfall. |
| **Stock** | `delivered` removes units, `returned` puts them back, `pending` does not touch stock. |
| **Avg Order Value** | Delivered sales ÷ delivered orders in the window. |
| **Net Margin** | Net profit ÷ delivered sales (percentage points vs the previous window). |
| **Return Rate** | Returned orders ÷ all orders in the window. |
| **Sell-Through** | Units shipped in the window ÷ (units shipped + units still in stock). |

Returned goods go back into inventory but their cost is still written off — the loss
metric is intentionally pessimistic about resale.

**Prices are a snapshot, not a live lookup.** An order stores `unitPrice` and
`unitCost` when it is booked (added, edited onto a different product, or imported),
and every figure above reads those fields. Repricing a product changes future orders
only — past sales, profit and reports stay as they were recorded. Rows saved before
the fields existed fall back to the catalogue price, so no old data has to be migrated.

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

## Importing data

The app starts empty. **Import data** takes one CSV or an aligned-table PDF and fills
Products, Vendors and Orders in a single pass — no need for three separate uploads.

```csv
Products
Name,Cost Price,Selling Price,Stock
Wireless Earbuds,3200,4500,48

Vendors
Name,Contact,Products Supplied
TechSource Traders,0300-1234567,Wireless Earbuds

Orders
Product,Vendor,Quantity,Date,Status
Wireless Earbuds,TechSource Traders,2,2026-11-01,delivered
```

- A blank line, a caption row (`Products` / `Vendors` / `Orders`) or a repeated header row
  ends a section; a file with only one of them works too. `Download template` gives the
  exact shape.
- Columns are matched on their names (case, spacing and punctuation insensitive) and the
  preview lists what each section resolved to before anything is written.
- Sections always load in dependency order, so an `Orders` block above `Products` still
  finds its rows. Orders and vendor catalogues reference **names**, matched against the
  file first and the dashboard second.
- A product or vendor name that already exists is skipped, not duplicated — re-uploading
  the same file only adds the new orders.
- Rows that are valid but odd are imported anyway and listed under **N worth a look**:
  a delivered order shipping more than the stock on hand (the level floors at 0), an
  order dated in the future, and a numeric date that could be read either way.
- Dates are read day-first (`13/05/2026` → 13 May). When both parts fit under 13 the
  import says so in the preview instead of guessing silently; ISO dates and prose dates
  pass through, and an impossible day such as `31/04/2026` is rejected rather than
  rolled into the next month.
- Separate per-entity tabs remain for hand-mapping awkward exports.

Every screen has a **Download template** button that writes a correct empty CSV for the
entity you are on — including the all-in-one layout — so you can paste your own rows into
a known-good header instead of hunting for the column names.

---

## Project structure

```
src/
  components/   Layout, Charts, ui.jsx (buttons, tables, form panel, slide-over),
                DataTable (search + filters + pagination), DateRangeFilter,
                ErrorBoundary (a crash shows a card, not a blank page),
                ImportPanel (one CSV/PDF → products, vendors and orders)
  context/      DataContext — one reducer for products/vendors/orders, stock effects,
                price snapshots, undo snapshots, toasts, the live clock and cross-tab sync
  hooks/        useNow — the ticking clock behind every live figure
  pages/        Dashboard, Products, Vendors, Orders, Reports (lazy-loaded per route)
  utils/        parse (zero-dependency CSV/PDF import), pdf (pdfjs, lazy chunk),
                metrics (live assembly), chartData (definitions), inventory (stock
                rules), format, csv, storage
vercel.json     SPA rewrite so a deep link refreshes instead of 404ing
.github/        CI workflow running npm run check on push and pull request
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
  refreshes the labels without re-filtering the whole order book or replaying chart
  animations every 15 seconds.
- Any add / edit / delete / undo recalculates immediately, and `storage` events keep
  other tabs in sync. The takeover is last-write-wins, so the toast that announces it
  carries an **Undo**: one click puts this tab's snapshot back, in every tab.

### Data & persistence

- The app starts empty — there is no seeded demo data, and no sample files are shipped.
  Use **Download template** on any import screen to generate a correct blank file, then
  fill it in.
- `src/utils/storage.js` writes `{ version, savedAt, state }` to `localStorage`. Bump
  `VERSION` only when an old snapshot would be *unsafe* to load: a mismatched version is
  discarded, which means a user's data disappears. Adding an optional field (like the
  order price snapshot) is read-side instead, so existing saves keep working.
- Swapping in a real API means replacing the reducer calls in `DataContext` and — for a
  true server feed — the `useNow` tick with a subscription / polling callback that
  dispatches into the same reducer; no page component reads the data source directly.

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
assembly with a fixed clock (`src/utils/metrics.test.js`), the inventory rules
(`src/utils/inventory.test.js`), the import engine — table splitting, column matching,
date reading and validation (`src/utils/parse.test.js`) and the combined-import reducer,
which is where ids are minted and names are resolved (`src/context/DataContext.test.js`).
126 tests, no DOM required. The UI is thin enough over those helpers that unit tests on
the utilities catch most regressions; component tests would need `jsdom`
(`npm i -D jsdom @testing-library/react`) if you want them.

GitHub Actions runs `npm run check` (lint + tests + build) on every push to `main` and
on pull requests (`.github/workflows/ci.yml`).

---

## Deploying

`npm run build` produces a static bundle, so any static host works. On Vercel the build
command is `npm run build` and the output directory is `dist`; `vercel.json` rewrites
every non-asset path to `index.html` so a refreshed deep link (`/orders`) serves the app
instead of a 404.

---

## Known limitations

- No auth and no server: the dataset lives in one browser profile, in `localStorage`.
- Prices are in PKR and formatting is hardcoded to `Rs` (single currency).
- "Realtime" means live recalculation and tab sync inside one browser, not a server
  push. Two devices editing at the same time still overwrite each other, and the tab
  that loses gets a snapshot back only by clicking Undo before the toast disappears.
- PDF import only extracts simple aligned tables; anything with merged cells or column
  spans should be exported as CSV instead.

## Roadmap

Real API layer, per-user preferences (currency, week start), chart drill-downs and
component-level tests.

---

## License

MIT — see [LICENSE](LICENSE).

---

## Backend, database and login (v1.2)

Data now lives on a **Python (Flask) + SQLite** backend instead of the browser.

```bash
pip install -r backend/requirements.txt
npm install && npm run build
python backend/app.py            # http://127.0.0.1:5000  (serves the built app + /api)
```

Development with hot reload: run `python backend/app.py` in one terminal and `npm run dev` in another (Vite proxies `/api`).
On Windows, `run.bat` does all of it in one go.

- **Login:** username `admin`, password `ops@2026`. Passwords are stored only as a salted scrypt hash in `backend/ops.db` (never plain text). Sessions use a signed, HttpOnly cookie (12 h); five wrong attempts per minute are throttled. Change the password by deleting the `admin` row in `users` and restarting with a different seed in `backend/app.py`.
- **Tables:** `users`, `meta`, `products`, `vendors`, `orders` (SQLite file `backend/ops.db`; override with `OPS_DB`).
- **API:** `POST /api/login`, `POST /api/logout`, `GET /api/session`, `GET|PUT /api/state` (login required).
- All dashboard logic (metrics, stock rules, imports, undo, cross-tab sync) is unchanged.
