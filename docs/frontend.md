# StockBase frontend guide

This document describes the frontend currently in the repository. It separates operational workflows from the engineering learning views and labels capabilities accurately.

## Stack and startup

- React 18 and TypeScript, built with Vite 6.
- React Router 6 provides browser-history navigation.
- Lucide React supplies icons; Recharts displays warehouse stock.
- Handwritten CSS in `src/styles.css`, `src/styles/workspace.css` and `src/styles/engineering.css` supplies the responsive layout and visual system.
- The frontend calls FastAPI at `http://localhost:8000/api` unless `VITE_API_URL` overrides it.

From `frontend/`, run `npm install` and `npm run dev`. Vite prints the local URL and may select another port if its default is busy. Build with `npm run build`. FastAPI CORS must allow the chosen frontend origin.

## App structure

`src/App.tsx` defines the routes. `src/layouts/AppLayout.tsx` provides a shared shell and selects one of two workspaces from the current route:

- **Inventory** groups Overview, Products, Stock operations, Warehouses, Movement history, Suppliers & catalogs, and Reports.
- **Engineering Lab** groups Query performance, Security & access, Storage & partitioning, Database connections, XML processing, and Transactions & audit. These are concise workspace labels; routes and API resources remain the same.

The workspace switcher navigates to the corresponding workspace home. The sidebar can collapse on desktop and becomes a slide-in navigation drawer on narrow screens. The header shows the current page title, an API health check with a manual refresh button, and a contextual “How this works” link on operational routes. It does not implement user accounts, search, or a help desk.

Page content lives in `src/pages/inventory/InventoryPages.tsx` and `src/pages/engineering/EngineeringPages.tsx`. Shared panels, tables, dialogs, loading/error/empty states and technical disclosures live in `src/components/ui.tsx`. The API helper in `src/services/api.ts` distinguishes network failures from HTTP/API errors. `src/hooks/useLoad.ts` provides page-level loading, error and reload state.

## Routes and current functionality

| Route | Visible features | Data and behavior |
|---|---|---|
| `/` | Inventory summary, warehouse stock chart, health summary, recent movements, navigation shortcuts. | `GET /dashboard`; chart and metrics come from the API. |
| `/products` | Product table, substring search, add-product dialog with category/supplier references, validation feedback. | `GET /products`, `/reference`; `POST /products`. |
| `/stock` | Receive, issue and transfer workflows; quantity/balance preview and current stock view. | Product/reference/stock endpoints and `POST /stock/in`, `/stock/out`, `/stock/transfer`. The API/database validate and commit the movement. |
| `/warehouses` | Warehouse directory, add-warehouse dialog, coordinate plot and nearest-location list. | `GET /warehouses`, `/reports/nearby`, stock data; `POST /warehouses`. The nearest query uses the documented fixed `(0,0)` origin. |
| `/history` | Directional movement ledger with product, location, quantity, timestamp and note. | `GET /history`; limited to the latest records returned by the API. |
| `/suppliers` | Supplier and catalog tabs; supplier form, XML catalog upload, import status/history and accepted-format example. | Supplier, reference and catalog endpoints; `POST /suppliers` and `POST /catalogs`. XML support follows the documented project format and size constraints. |
| `/reports` | Low-stock rule and affected-product list, shortage summary and shortcut to receive stock. | `GET /reports/low-stock`; the rule is total available stock at or below the product reorder level. |
| `/lab` — Query performance | Four tabs: Selection, Joins, Bitmap scans and Query plans. Run controls and a small set of plan-derived results lead; SQL, estimates, buffers, full plans, lab data setup and server capabilities are in collapsed details. | `/lab/selection`, `/lab/joins`, `/lab/bitmap`, `/lab/query-plan`, `/lab/capabilities`, and optional seed endpoint. Measurements are local observations. |
| `/security` — Security & access | A short list of implemented controls with local configured-role evidence and example SQL in a collapsed section. | Primarily explanatory. It does not change roles or authenticate as a different database user; local grant values can differ by clone. |
| `/architecture` — Storage & partitioning | Partition strategy/count, one parent-child partition tree, attached child names observed in the recent-history plan, returned time/rows, and worker fields only if present. Bounds, maintenance SQL and the full plan are collapsed. | `/lab/partitions` and `/lab/query-plan`. A child is reported as scanned only when its relation name appears in the returned plan. |
| `/distributed` — Database connections | The actual React → FastAPI → current PostgreSQL path, FDW availability and foreign-table count. | `GET /lab/federation`. It reports current configuration; it does not provision remote databases or implement distributed commits. |
| `/xml` — XML processing | A compact XML → validation → database flow and import-history table with supplier, imported-product count, status and timestamp. XML/XSD detail is collapsed; the operational catalog manager remains on Suppliers & catalogs. | Catalog and supplier endpoints. PostgreSQL XML support is used; the project does not execute XQuery. |
| `/transactions` — Transactions & audit | The audit table leads, showing timestamp, product, warehouse, before/after quantities, change and database actor. Routine sequence is collapsed and identified as explanatory, not a live trace. | `GET /audit`; rows are live database results. |

## UI behavior and accessibility

- Operational pages prioritize live data, a clear primary action, concise status feedback, and page-specific technical details.
- Engineering pages use one concise description, direct controls, a small set of returned metrics, one main visualization or record table, and a short observation. SQL, estimates, buffers, full plans, optional data setup and configuration details remain in collapsed disclosures. Selection, join and bitmap visuals use returned plan labels and values. The execution-plan tree starts collapsed and supports expanding individual or all nodes; expanded nodes show estimates, actual rows/times, loops, buffers, conditions and fields when returned.
- Default query views show execution time, returned rows, a single visualization and a concise observation. Estimates, buffers, loops, SQL, JSON and detailed plan nodes stay inside collapsed technical sections. Join flow follows the returned plan tree; the bitmap pipeline marks which stages were reported. Partition bounds are noted once in collapsed details when the metadata API returns names only.
- Security lists implemented controls and keeps the local role name and SQL example collapsed; operational controls remain separate from administrator-run role exercises. Database connections shows the configured primary and live FDW/foreign-table status without depicting an unconfigured remote node. XML examples are collapsed; catalog status/counts come from the API. Audit records include before/after quantities, difference, database actor and timestamp.
- Shared tables provide horizontal scrolling on small screens. Forms and dialogs use native labels/controls, show API errors, disable submission while pending, and keep keyboard focus within open dialogs; Escape closes a dialog and focus returns to its trigger.
- Navigation has visible focus styles, active-route styling and a mobile drawer. Reduced-motion preferences are respected.
- Charts include textual labels/legends and accompanying page explanations; the underlying tables or metrics carry the data in text as well.

## Styling and visual system

The design uses a dark navy navigation rail beside a light workspace, teal action accents, readable slate text, and subtle separators. Typography uses Manrope/DM Sans with system fallbacks and DM Mono for SQL and database identifiers. Inventory retains its existing panel styling. Engineering pages use larger type, generous section spacing, flat data sections, direct controls and collapsed technical details instead of repeated dense cards. Breakpoints at 1180, 900 and 680 pixels adjust columns, navigation, forms and table overflow. The stylesheet includes keyboard focus treatment and a reduced-motion override.

## Data flow and diagnostics

`request()` in `src/services/api.ts` handles JSON and form uploads and raises an `ApiError` with status/details for HTTP errors. A network failure is reported separately. `useLoad()` owns the initial load, page error and reload state; pages refresh after successful writes. The header checks the API health endpoint when mounted and when its refresh control is selected; it does not poll continuously.

If data is unavailable, verify PostgreSQL, FastAPI, `VITE_API_URL`, CORS, schema initialization and the API response. Do not put the database password in frontend configuration: the browser only talks to FastAPI, while `DATABASE_URL` stays in the backend's local ignored `.env` file.
