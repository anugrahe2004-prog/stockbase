# StockBase page guide and end-to-end walkthrough

This guide follows the current application as a student would use it, then explains the database work behind each step. StockBase has an Inventory workspace for day-to-day operations and an Engineering Lab workspace for database evidence and learning. A page label does not mean every related syllabus item is operationally implemented. Status and limits are stated below.

## Current interface orientation

The dark navigation rail switches between **Inventory** and **Engineering Lab**. The active workspace shows only its related navigation links, while the page header keeps the current section and page visible. On a narrow screen, use the menu button to open the navigation drawer. The top-right connection indicator checks the FastAPI health endpoint; use its refresh control to check again.

The Inventory pages use a light workspace for tables, forms, reports and stock actions. The Engineering Lab presents a problem, the implementation used by this project, the status of the evidence and its limitations before showing plans or metadata. Expand “Database behind this page” or other technical disclosures on operational pages for the related implementation detail. This walkthrough’s API behaviors and topic mapping remain the reference for what each route actually does.

## Before the walkthrough

1. Start the local PostgreSQL service and make sure the project database has been initialized with `database/001_schema.sql`, `database/002_seed.sql`, `database/004_catalogs.sql` and `database/006_views.sql` as described in the root README.
2. In a backend terminal, activate the project environment, set `DATABASE_URL` through the local `.env`, and run:

   ```powershell
   py -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
   ```

3. In another terminal, run `cd frontend`, `npm install` once, then `npm run dev`. Open the Vite URL printed in that terminal. If port 5173 is occupied, Vite may select 5174.
4. Check `http://127.0.0.1:8000/api/health` returns `{"status":"ok", ...}`. The interface should show **Database connected** in its header.

The checked-in seed file gives each clone the same starter categories, suppliers, products, warehouses and stock. Additional walkthrough records are local database data and do not travel through Git. This working database also contains a fictional **Riverside Office Supply Co.** scenario: recycled A4 paper, a USB-C cable catalog item, and a Riverside Distribution Center. It illustrates the product, supplier, warehouse and catalog workflows; it is not required for a fresh setup.

## Page reference: what it is and which ADBMS topics it connects to

| Page | What the student sees and can do | ADBMS relationship | Implementation status and limit |
|---|---|---|---|
| **Overview** `/` | Active product count, total units, inventory value, warehouse count, low-stock count, warehouse chart, recent movements and database status. | Module 1: joins, aggregation, grouping, relational query processing. Additional: views and reporting. | Operational. Values are queried from PostgreSQL; it does not download full tables to calculate totals in the browser. |
| **Products** `/products` | Search by SKU or product name, add a product with category/supplier, price and reorder threshold, inspect current total quantity. | Module 1: selection, indexes, query cost. Module 2: parameterized SQL. Additional: candidate keys and constraints. | Operational search and create. Search is substring matching; category/supplier filter controls, editing and deactivation are not exposed in this page. |
| **Stock operations** `/stock` | Receive, issue and transfer units; see per-product, per-warehouse balances and low status. | Module 1: update query processing. Module 2: constrained writes. Additional: ACID, row locks, routines and triggers. | Operational. The database rejects negative balances and invalid transfers; the UI uses a shared product/warehouse/quantity form for receipt and issue. |
| **Warehouses** `/warehouses` | Add a warehouse with a name, location label and Cartesian X/Y coordinates; compare locations ordered by distance from `(0,0)` and their stock totals. | Module 1: indexes. Module 4: spatial indexing. Module 3: centralized warehouse architecture. | Operational. GiST nearest-neighbor search uses PostgreSQL `point`; units are illustrative Cartesian units, not geographic distance. The page's search origin is fixed at `(0,0)`. |
| **Movement history** `/history` | Latest stock receipts, issues and transfer legs with product, warehouse, amount, timestamp and note. | Module 1: joins and time-range predicates. Module 3: range partitioning and pruning. Additional: transaction ledger. | Operational, showing the most recent 200 rows. Partition creation for future years is a documented maintenance step. |
| **Suppliers & catalogs** `/suppliers` | Add a supplier, see the supplier list, upload an XML catalog, inspect catalog import status and count. | Module 5: semi-structured XML, XSD and XML-to-relational mapping. Module 2: bounded parameters. | Operational for the documented catalog format. Parsing is size-limited and entity/network resolution is disabled. This is not an arbitrary supplier-format mapper. |
| **Reports** `/reports` | Low-stock product list and summary count. | Module 1: selection, aggregation and views. Additional: business rule enforcement. | Operational. Low stock consistently means total available quantity across all warehouses is less than or equal to the product's reorder level. |
| **Query performance** `/lab` | Use Selection, Joins, Bitmap scans and Query plans. Run a query, review a few returned results and open technical details only when needed. | Module 1: selection, cost, joins, optimization. Module 3: partition pruning and possible parallelism. Module 4: bitmap scan and optional Bloom extension. | Experimental. `EXPLAIN ANALYZE` results are local measurements. PostgreSQL chooses join algorithms; the page does not force all join methods. Timings vary by machine and data. |
| **Security & access** `/security` | Review parameterized queries, constraints, the configured local application role and audit controls. SQL and role details are collapsed. | Module 2: threats, SQL injection control, DAC and RBAC. | Bound values are used in API SQL; `database/003_security.sql` is an administrator-run role exercise. The page does not change roles or prove a production deployment is secure. Local grants can differ by clone. |
| **Storage & partitioning** `/architecture` | Inspect the partition strategy, one parent-child tree, recent-history query result and only child scans present in its returned plan. | Module 3: client/server architecture, partitioning, query execution. | Partition metadata and plan are live. Worker execution is hardware/configuration dependent and shown only if returned. Replication is not configured. |
| **Database connections** `/distributed` | See the actual client → API → current PostgreSQL path and check FDW/foreign-table status. | Module 3: architectures, distribution. Module 4: FDW, transparency, distributed transaction limits. | Informational capability check. No remote database is provisioned and no cross-node commit protocol is implemented. |
| **XML processing** `/xml` | Review the compact XML validation flow and catalog import history; use Suppliers & catalogs for catalog management. | Module 5: XML data, XSD, XPath, XMLTABLE and object-relational database capabilities. | Operational for the supplied format. PostgreSQL supports XPath/XMLTABLE here, not XQuery. |
| **Transactions & audit** `/transactions` | Inspect database-generated audit events. The stored routine sequence is available as explanatory detail. | Additional transaction topics: ACID, locks, MVCC, triggers and stored routines. | Operational transfer and audit trail. The routine description is not a live execution trace. A dedicated deadlock, isolation-level or cross-node transaction experiment is not included. |

## End-to-end walkthrough: user view, then technical view

### 1. Start the system and orient yourself

**User view.** Start PostgreSQL, FastAPI and Vite as described above. Open the Vite URL. The left sidebar separates **Workspace** pages, where stock work happens, from **Engineering** pages, where database behavior is inspected. Confirm the top-right badge says **Database connected**.

**Technical view.** The browser loads a React single-page application. It calls `GET /api/health` when the app mounts. FastAPI opens a Psycopg connection using `DATABASE_URL`; the health query returns the current database name and timestamp. React displays the connected state only after that request succeeds. This is a centralized client/server setup (Module 3), not a browser-to-database connection.

### 2. Review the Overview dashboard

**User view.** Open **Overview**. Read the active products, available units, inventory value, warehouse count and low-stock count. Compare the warehouse chart with the recent movements list. Use **Record stock movement** to open the stock workflow, or follow **How this works** to see the related engineering view. These are useful checks before changing stock.

**Technical view.** `GET /api/dashboard` runs PostgreSQL aggregations over `inventory.product_stock`, a grouped view that joins products with stock and calculates quantity and extended value. A separate low-stock subquery uses `inventory.low_stock`; warehouse totals use `LEFT JOIN`, `SUM` and `GROUP BY`; recent movements join the partitioned transaction parent to stock, products and warehouses. This demonstrates Module 1 selection, joins, grouping and aggregate evaluation.

### 3. Find or add a product

**User view.** Open **Products** and enter part of a SKU or product name in the search field; use **Clear** to remove the filter. To add an example, open **Add product**, enter a unique SKU and name, optionally choose a category and supplier, then provide a nonnegative unit price and reorder level. The new product should appear in the catalog. Product search currently requests a bounded catalog result set and filters by substring; it does not expose category/supplier filter controls.

**Technical view.** The search calls `GET /api/products?search=...`; FastAPI binds the value using Psycopg placeholders and filters with `ILIKE`. The query joins category, supplier and stock data and groups rows in PostgreSQL. New products use `POST /api/products`, Pydantic input checks, and a parameterized `INSERT`. The unique SKU, foreign keys, `NUMERIC` price and nonnegative `CHECK` constraints are enforced by PostgreSQL. This connects Module 1 indexing and selection with Module 2 injection prevention.

### 4. Add a supplier and import an XML catalog

**User view.** Open **Suppliers & catalogs** and choose the Supplier or Catalogs tab. Add a demo supplier if needed. In the catalog form, select a supplier and upload a catalog matching this shape:

```xml
<catalog>
  <item sku="DEMO-PART-01">
    <name>Replacement part</name>
    <price>12.50</price>
  </item>
</catalog>
```

The page reports how many new products were added and shows the catalog record. An existing SKU is skipped instead of duplicated.

**Technical view.** The browser sends multipart form data to `POST /api/catalogs?supplier_id=...`. `lxml` parses the document with external entity, DTD loading and network access disabled, then checks it against the XSD. The API passes validated XML as a bound parameter to `inventory.import_catalog`. PostgreSQL stores the original `xml` document and uses `XMLTABLE` to project item attributes/elements into relational columns. `ON CONFLICT` handles duplicate SKUs. XPath and XMLTABLE are demonstrated; PostgreSQL XQuery is not. This is Module 5 semi-structured data and schema validation.

### 5. Inspect warehouses and their spatial ordering

**User view.** Open **Warehouses**. The seeded warehouses appear with coordinates and unit totals. Add a separate demo warehouse by entering a unique name, a location label, and X/Y values. The list orders locations by distance from the page's reference point `(0,0)`.

**Technical view.** The add form calls `POST /api/warehouses`; the API constructs `point(x,y)` in a parameterized SQL statement. The list calls `GET /api/warehouses`, `/api/stock` and `/api/reports/nearby`. The nearby query orders by the PostgreSQL point `<->` operator and uses the GiST point index when the planner chooses it. This is Module 4 spatial indexing. It is a Cartesian demonstration and must not be described as latitude/longitude or real geographic distance.

### 6. Receive, issue and transfer stock

**User view.** Open **Stock operations** and choose **Receive stock**, **Issue stock**, or **Transfer stock**. Select a product and location(s), enter a positive whole quantity and optionally add a note. The form shows a preview, then refreshes the balances after success. For a transfer, choose different source and destination warehouses. A preview is only advisory: PostgreSQL checks the final balance. The operation should reject an issue larger than available stock, leaving the balance unchanged.

**Technical view.** Receipt and issue call `POST /api/stock/in` and `/api/stock/out`; both call `inventory.adjust_stock` with a positive or negative delta. The function updates only if the resulting quantity remains nonnegative, then inserts a movement row. Transfer calls `POST /api/stock/transfer` and `inventory.transfer_stock`: it rejects identical warehouses and nonpositive amounts, locks both stock rows in stable ID order, checks available source quantity, updates both balances, and writes one transfer plus two movement records. The trigger writes audit rows for stock changes. These operations use one PostgreSQL transaction, so any raised error rolls back the whole operation. This demonstrates constraints, routines, ACID, row locking, and triggers.

### 7. Review movements and audit history

**User view.** After the stock work, open **Movement history** and confirm receipt, issue and both transfer legs appear. Then open **Transactions & audit** to inspect the audit rows, including before/after quantities and the database actor.

**Technical view.** `GET /api/history` reads the partitioned `inventory.stock_transactions` parent, joins through inventory to identify product and warehouse, orders by timestamp, and limits the result to 200 records. `GET /api/audit` reads `inventory.audit_log`. The AFTER INSERT/UPDATE trigger generates audit records from the balance changes; ordinary application access is intended to read this history without directly editing it. The transaction parent is range-partitioned on `created_at`, with an explicit current/demo partition and a default partition. This connects Module 3 partitioning with additional concurrency and audit concepts.

### 8. Check low-stock reports

**User view.** Open **Reports** and review products at or below their reorder threshold. A transfer between warehouses changes location-level balances but does not change total stock for that product; a receipt or issue changes the total and may add or clear a low-stock alert.

**Technical view.** `GET /api/reports/low-stock` selects from `inventory.low_stock`, which derives product totals across all warehouse positions. The dashboard uses the same view, keeping the business rule consistent. PostgreSQL performs the aggregation and selection. This demonstrates Module 1 views, grouping and report queries.

### 9. Run the Query Processing lab

**User view.** Open **Query performance**. Choose Selection, Joins, Bitmap scans or Query plans. Run selection with a bucket value, compare the returned plan paths and measured execution times, and open the technical details when you want node-level details or raw JSON. Run the join and bitmap experiments to see plan-derived flows. The experiment setup and server capabilities are in collapsed details. If the lab tables are empty on a fresh clone, prepare the isolated lab data there or call `POST /api/lab/seed-experiments?rows=1000` from the API docs, then rerun the experiments.

**Technical view.** `GET /api/lab/selection` executes `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON)` for the planner default and a transaction-local sequential-scan comparison; planner flags are rolled back. `/api/lab/joins` reports the actual optimizer-selected plan on `lab.join_left` and `lab.join_right`; the visualization follows its returned node hierarchy rather than assuming a join algorithm. `/api/lab/bitmap` reports the current plan over ordinary indexes; PostgreSQL does not provide a standalone bitmap-index type. Detailed execution trees start collapsed and retain estimates, actual rows/times, loops, buffers, conditions, SQL where available and raw JSON. All plans and timings come from the local server and vary with statistics, data size, hardware and cache. These are Module 1 experiments, with Module 3 partition metadata and Module 4 bitmap-scan coverage.

### 10. Inspect security, architecture and distribution

**User view.** Open **Security & access** to review how values are parameterized and which roles the optional SQL exercise defines. Open **Storage & partitioning** to see attached transaction partitions and the recent-history plan. Open **Database connections** to check the local server's FDW status and read the limits before describing the project.

**Technical view.** Security controls are implemented in the API with `%s` bound values and in PostgreSQL constraints and stored routines. `database/003_security.sql` is an administrator-run teaching script for reader/writer group roles; it does not dynamically alter roles from the UI. The architecture page reads `GET /api/lab/partitions` and a real recent-history plan. The distributed page reads `GET /api/lab/federation`, which checks extension and foreign-table metadata. No remote connection, remote credentials, replicated writes or two-phase commit are configured. Module 2 parameterization is operational; Module 3 architecture/partitioning is implemented; Module 4 federation is optional and currently status-only.

## What to say during the presentation

- Point out which result is a database observation and which is explanatory text.
- Explain that planner cost is an estimate, while `EXPLAIN ANALYZE` executes the query and reports observed time. Neither timing nor a particular join/parallel plan is guaranteed across machines.
- State the low-stock rule precisely: total available quantity across warehouses is compared with the reorder level.
- State the system limit precisely: ordinary inventory operations run on one PostgreSQL primary; FDW federation and distributed commit are not configured.
- Explain that the demo database is seeded locally; each teammate's Git clone initializes its own database from the same checked-in SQL and seed files.
