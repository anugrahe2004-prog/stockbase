# StockBase ER diagram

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

One product may be stocked in many warehouses; one warehouse may contain many products. The `inventory.stock` relation resolves that many-to-many relationship and guarantees one balance per product and warehouse. A stock row can have many transaction and audit records. A product refers optionally to one category and one supplier. A supplier can upload many catalog documents. A transfer identifies one product and two distinct warehouses.

Functional dependencies include `product_id → sku, product_name, category_id, supplier_id, unit_price, reorder_level`, `inventory_id → product_id, warehouse_id, quantity`, and `(product_id, warehouse_id) → inventory_id, quantity`. The catalog uses integer money with `NUMERIC`; point coordinates are illustrative Cartesian values. Product totals are computed in a view rather than copied into a second balance column.
