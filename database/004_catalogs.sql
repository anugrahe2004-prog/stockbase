\set ON_ERROR_STOP on
CREATE OR REPLACE FUNCTION inventory.import_catalog(p_supplier_id bigint,p_name text,p_document xml)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE inserted_count integer; catalog_key bigint;
BEGIN
 IF coalesce(array_length(xpath('/catalog/item',p_document),1),0)=0 THEN RAISE EXCEPTION 'Catalog must contain at least one /catalog/item'; END IF;
 INSERT INTO inventory.supplier_catalogs(supplier_id,catalog_name,catalog_data,validation_status)
 VALUES(p_supplier_id,p_name,p_document,'VALIDATED') RETURNING catalog_id INTO catalog_key;
 WITH items AS (SELECT DISTINCT ON (x.sku) x.sku,x.name,x.price FROM XMLTABLE('/catalog/item' PASSING p_document COLUMNS sku text PATH '@sku',name text PATH 'name',price numeric PATH 'price') x WHERE x.sku IS NOT NULL ORDER BY x.sku),
 added AS (INSERT INTO inventory.products(sku,product_name,supplier_id,unit_price) SELECT sku,name,p_supplier_id,price FROM items WHERE sku IS NOT NULL AND name IS NOT NULL AND price>=0 ON CONFLICT(sku) DO NOTHING RETURNING product_id)
 SELECT count(*) INTO inserted_count FROM added;
 UPDATE inventory.supplier_catalogs SET imported_product_count=inserted_count,imported_at=now() WHERE catalog_id=catalog_key;
 RETURN inserted_count;
END $$;
