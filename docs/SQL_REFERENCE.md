# SQL reference

| Object | Definition / behavior | Parameters and result |
|---|---|---|
| `inventory.categories` | Unique category names | Category ID primary key |
| `inventory.suppliers` | Supplier contacts | Supplier ID primary key |
| `inventory.products` | Product master; unique SKU, nonnegative NUMERIC price and reorder level | References category and supplier |
| `inventory.warehouses` | Warehouse and Cartesian `point` | GiST supports nearest-neighbor lookup |
| `inventory.stock` | One balance per product and warehouse; quantity check ≥ 0 | `UNIQUE(product_id,warehouse_id)` |
| `inventory.stock_transactions` | Append-only movement ledger partitioned by `created_at` | Composite `(transaction_id,created_at)` primary key |
| `inventory.stock_transfers` | Transfer business record | Identical source/destination rejected |
| `inventory.audit_log` | Database-triggered old/new stock values | Application reads through API |
| `inventory.supplier_catalogs` | Original PostgreSQL XML and import metadata | XSD validation runs in API |
| `inventory.product_stock` | Aggregate product quantity and cost | Used by dashboard |
| `inventory.low_stock` | Active products with total units ≤ reorder | Same total-across-warehouses rule as report |
| `inventory.warehouse_stock_value` | Product count, units and extended cost by warehouse | Reporting view |

## Routines

- `inventory.ensure_stock_row(product_id, warehouse_id) → inventory_id`: idempotently makes a zero-balance position and returns its ID.
- `inventory.adjust_stock(product_id, warehouse_id, delta, remarks) → quantity`: requires nonzero delta, updates only if the result is nonnegative, and records STOCK_IN or STOCK_OUT. A failure aborts the calling transaction.
- `inventory.transfer_stock(product, source, destination, quantity, remarks) → transfer_id`: rejects same warehouse or nonpositive quantity; locks rows in ascending ID order, checks source, updates two balances, then inserts transfer and paired movements atomically.
- `inventory.audit_stock_change()`: AFTER INSERT/UPDATE trigger function adds audit row with actor and quantities.
- `inventory.import_catalog(supplier_id, name, xml) → inserted count`: stores XML, expands XMLTABLE rows, skips existing SKU values and records import count. API XSD validation is required first.

## Indexes and example plans

`products_sku_hash_idx` supports SKU equality; the unique SKU B-tree also supports equality and ordering. `products_category_idx` is a partial active-product B-tree. `products_name_trgm_idx` is GIN trigram search. `warehouses_coordinates_gist_idx` supports point nearest-neighbor; `stock_transactions_inventory_time_idx` and BRIN timestamp index support history. `lab_selection_bucket_idx` drives selection experiments. Hash/GiST/GIN extension/operator support and planner choice vary by PostgreSQL version and available extensions.

Try `EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT ...` through `/api/lab/query-plan`. Actual timing is measured for that local run; planner cost is an estimate and must not be presented as milliseconds.

## Permissions

`database/003_security.sql` creates NOLOGIN group roles, grants read and selected writer access, and grants execute on inventory routines. Roles require a separate LOGIN role to inherit membership in a real deployment. This classroom script is optional; the current app connects with the credential in local `.env`. Use `psql` as a database administrator to run it.

## XML statements

`xpath('/catalog/item/@sku', xml)` returns XPath nodes. `XMLTABLE('/catalog/item' PASSING xml COLUMNS sku text PATH '@sku', name text PATH 'name', price numeric PATH 'price')` maps XML nodes into relational columns. PostgreSQL supports XPath 1.0 functions and XMLTABLE; XQuery is not available.

## Parameter safety

API queries use Psycopg `%s` value placeholders and pass parameters in a separate tuple. Never insert user input into SQL identifiers or SQL fragments. Where the lab selects among query variants, it uses a fixed allow-list of SQL statements.
