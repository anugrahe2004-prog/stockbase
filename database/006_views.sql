\set ON_ERROR_STOP on
CREATE OR REPLACE VIEW inventory.warehouse_stock_value AS
 SELECT w.warehouse_id,w.warehouse_name,count(DISTINCT i.product_id) AS product_count,
 coalesce(sum(i.quantity),0)::bigint AS units,
 coalesce(sum(i.quantity*p.unit_price),0)::numeric(14,2) AS stock_value
 FROM inventory.warehouses w LEFT JOIN inventory.stock i USING(warehouse_id)
 LEFT JOIN inventory.products p USING(product_id) GROUP BY w.warehouse_id;
