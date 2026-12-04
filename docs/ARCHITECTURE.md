# StockBase architecture

## Three-tier deployment

```mermaid
flowchart LR
  U[Student browser] -->|React / TypeScript · REST JSON| F[FastAPI]
  F -->|Psycopg 3 · parameterized SQL| P[(PostgreSQL primary)]
  P --> I[inventory schema]
  P --> L[lab schema]
  P -. optional postgres_fdw .-> R[(Remote warehouse database)]
```

The browser never accesses PostgreSQL directly. FastAPI binds query parameters using Psycopg. Inventory writes use database routines so constraints, locks, stock changes, movements and audit records stay in one transaction.

## Entity relationships

```mermaid
erDiagram
  CATEGORIES ||--o{ PRODUCTS : classifies
  SUPPLIERS ||--o{ PRODUCTS : supplies
  PRODUCTS ||--o{ STOCK : stored_as
  WAREHOUSES ||--o{ STOCK : holds
  STOCK ||--o{ STOCK_TRANSACTIONS : records
  STOCK ||--o{ AUDIT_LOG : audits
  PRODUCTS ||--o{ STOCK_TRANSFERS : transferred
  WAREHOUSES ||--o{ STOCK_TRANSFERS : source_or_destination
  SUPPLIERS ||--o{ SUPPLIER_CATALOGS : provides
```

Products have unique SKUs; stock has one row per product/warehouse; the stock transaction primary key includes its timestamp because PostgreSQL requires partition keys in unique constraints. Stock transfer IDs are separate business records. Functional dependencies include `product_id → sku, product_name, category_id, supplier_id, unit_price, reorder_level`; `inventory_id → product_id, warehouse_id, quantity`; and `(product_id, warehouse_id) → inventory_id, quantity`. These relationships keep category, supplier and warehouse facts in their own tables (3NF). Product totals are calculated in views rather than persisted as duplicated balances.

## Stock transfer transaction

```mermaid
sequenceDiagram
  participant UI as React
  participant API as FastAPI
  participant DB as PostgreSQL
  UI->>API: POST /api/stock/transfer
  API->>DB: SELECT inventory.transfer_stock(...)
  DB->>DB: Lock both stock rows in stable ID order
  DB->>DB: Decrement source; increment destination
  DB->>DB: Insert transfer and paired movement rows
  DB->>DB: Audit trigger logs both stock changes
  DB-->>API: Commit transfer ID (or rollback all on error)
  API-->>UI: JSON result
```

## Isolation boundaries and query flow

`inventory` contains operational data and routines. `lab` contains separate benchmark tables so plan-control experiments cannot alter stock. `federation` is reserved for optional foreign tables. The product catalog joins products, categories, suppliers and stock; dashboard aggregates happen in PostgreSQL. In `inventory.stock_transactions`, timestamp range partitions route movement rows and let suitable date predicates prune unrelated partitions.

## XML workflow

The API reads at most 2 MB, parses with external entity and network resolution disabled, validates against the catalog XSD, then sends the XML as a bound parameter. One PostgreSQL transaction stores the source XML and uses `XMLTABLE` to import new product rows. Duplicate SKUs are skipped. XPath is supported by PostgreSQL; PostgreSQL does not implement XQuery.

## Distributed processing limits

The runnable app is a centralized client/server system. `postgres_fdw` can query a configured remote node, but this starter does not provision that node, provide credentials, promise autonomous remote availability, or coordinate distributed writes with two-phase commit. Each team clone normally uses its own local database.
