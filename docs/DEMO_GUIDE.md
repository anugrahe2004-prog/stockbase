# StockBase presentation guide

## 8–12 minute walkthrough

1. **Problem and architecture (1 min).** Explain shared inventory visibility and the React → FastAPI → PostgreSQL design. Each clone initializes its own database from versioned SQL.
2. **ER design and dashboard (1 min).** Show products, stock positions, warehouses and the aggregate dashboard. Low-stock means total units across warehouses are at or below the reorder level.
3. **Safe operations (1.5 min).** Receive 5 units of `ELEC-100` at Central. Issue 2. Transfer 3 from Central to East. Point out that same-warehouse and insufficient-stock transfers fail.
4. **Audit and history (45 sec).** Show the paired transfer movements and audit trigger rows created automatically by PostgreSQL.
5. **Query processing (1.5 min).** In the API docs, call `POST /api/lab/seed-experiments?rows=10000`; then run `/api/lab/selection?bucket=7` and `/api/lab/joins`. Explain estimated cost vs actual time and that planner decisions vary.
6. **Security (1 min).** Show bound parameters in `backend/app/main.py`; describe optional reader/writer roles from `database/003_security.sql`. Never show real credentials.
7. **Partitioning, indexing and location (1.5 min).** Inspect `/api/lab/partitions`, plan a recent-history query, show the warehouse nearest-neighbor ordering and explain Cartesian units. Mention bitmap scans and extension detection honestly.
8. **XML import (1 min).** Import the XML example below for a seeded supplier. Show validation, catalog record and newly inserted SKU.
9. **Limits and syllabus wrap-up (45 sec).** Operational core is centralized; FDW is optional, no distributed commit is configured, and PostgreSQL has XPath/XMLTABLE but no XQuery.

Sample catalog:

```xml
<catalog>
  <item sku="DEMO-900"><name>Demo replacement part</name><price>12.50</price></item>
</catalog>
```

For import choose a supplier ID from `/api/reference` and upload the XML in Suppliers & catalogs. If `DEMO-900` is already present, the import succeeds with zero new products.

## Five-minute version

1. State problem and architecture (30 sec).
2. Dashboard and 3NF entity relationships (45 sec).
3. Record stock receipt and one transfer; show movement/audit (1 min 15 sec).
4. Run selection/join plan endpoints and explain cost (1 min).
5. Show transaction partitions, coordinate search and XML import path (1 min).
6. State real limits and conclude with syllabus coverage (30 sec).

## Recovery and reset

If an operation returns conflict, refresh the stock page and pick a seeded position with enough units or receive stock first. To reset the optional Compose demo database only after backing up any work, stop it with `docker compose down -v` and start it again; initialization scripts rerun against the new empty volume. For a locally installed PostgreSQL instance, create a fresh project database and apply scripts from the README. Do not reset a teammate's shared hosted database without agreement.
