\set ON_ERROR_STOP on
CREATE EXTENSION IF NOT EXISTS btree_gist;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE SCHEMA IF NOT EXISTS inventory;
CREATE SCHEMA IF NOT EXISTS lab;
CREATE SCHEMA IF NOT EXISTS federation;
CREATE SEQUENCE IF NOT EXISTS inventory.stock_transaction_id_seq;

CREATE TABLE inventory.categories (
 category_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 category_name text NOT NULL UNIQUE,
 description text
);
CREATE TABLE inventory.suppliers (
 supplier_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 supplier_name text NOT NULL,
 email text,
 phone text,
 address text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory.products (
 product_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 sku text NOT NULL UNIQUE,
 product_name text NOT NULL,
 category_id bigint REFERENCES inventory.categories,
 supplier_id bigint REFERENCES inventory.suppliers,
 description text,
 unit_price numeric(12,2) NOT NULL CHECK(unit_price >= 0),
 reorder_level integer NOT NULL DEFAULT 0 CHECK(reorder_level >= 0),
 is_active boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory.warehouses (
 warehouse_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 warehouse_name text NOT NULL UNIQUE,
 location text NOT NULL,
 coordinates point NOT NULL,
 description text,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory.stock (
 inventory_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id bigint NOT NULL REFERENCES inventory.products,
 warehouse_id bigint NOT NULL REFERENCES inventory.warehouses,
 quantity integer NOT NULL DEFAULT 0 CHECK(quantity >= 0),
 updated_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(product_id,warehouse_id)
);
CREATE TABLE inventory.stock_transactions (
 transaction_id bigint NOT NULL DEFAULT nextval('inventory.stock_transaction_id_seq'),
 inventory_id bigint NOT NULL REFERENCES inventory.stock,
 transaction_type text NOT NULL CHECK(transaction_type IN ('STOCK_IN','STOCK_OUT','TRANSFER_IN','TRANSFER_OUT')),
 quantity integer NOT NULL CHECK(quantity > 0),
 reference_id text,
 remarks text,
 performed_by text NOT NULL DEFAULT current_user,
 created_at timestamptz NOT NULL DEFAULT now(),
 PRIMARY KEY(transaction_id,created_at)
) PARTITION BY RANGE(created_at);
CREATE TABLE inventory.stock_transactions_default PARTITION OF inventory.stock_transactions DEFAULT;
CREATE TABLE inventory.stock_transfers (
 transfer_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 product_id bigint NOT NULL REFERENCES inventory.products,
 source_warehouse_id bigint NOT NULL REFERENCES inventory.warehouses,
 destination_warehouse_id bigint NOT NULL REFERENCES inventory.warehouses,
 quantity integer NOT NULL CHECK(quantity > 0),
 status text NOT NULL DEFAULT 'COMPLETED' CHECK(status IN ('COMPLETED')),
 performed_by text NOT NULL DEFAULT current_user,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK(source_warehouse_id <> destination_warehouse_id)
);
CREATE TABLE inventory.audit_log (
 audit_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 inventory_id bigint NOT NULL REFERENCES inventory.stock,
 operation_type text NOT NULL,
 old_quantity integer,
 new_quantity integer,
 changed_by text NOT NULL,
 changed_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE inventory.supplier_catalogs (
 catalog_id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 supplier_id bigint NOT NULL REFERENCES inventory.suppliers,
 catalog_name text NOT NULL,
 catalog_data xml NOT NULL,
 validation_status text NOT NULL CHECK(validation_status IN ('VALIDATED')),
 imported_product_count integer NOT NULL DEFAULT 0,
 uploaded_at timestamptz NOT NULL DEFAULT now(),
 imported_at timestamptz
);

CREATE OR REPLACE FUNCTION inventory.ensure_stock_row(p_product bigint,p_warehouse bigint)
RETURNS bigint LANGUAGE plpgsql AS $$ DECLARE r bigint; BEGIN
 INSERT INTO inventory.stock(product_id,warehouse_id) VALUES(p_product,p_warehouse)
 ON CONFLICT(product_id,warehouse_id) DO NOTHING;
 SELECT inventory_id INTO r FROM inventory.stock WHERE product_id=p_product AND warehouse_id=p_warehouse;
 RETURN r;
END $$;

CREATE OR REPLACE FUNCTION inventory.audit_stock_change() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN
 INSERT INTO inventory.audit_log(inventory_id,operation_type,old_quantity,new_quantity,changed_by)
 VALUES(NEW.inventory_id, TG_OP, CASE WHEN TG_OP='INSERT' THEN NULL ELSE OLD.quantity END, NEW.quantity, current_user);
 RETURN NEW;
END $$;
CREATE TRIGGER stock_audit AFTER INSERT OR UPDATE ON inventory.stock
FOR EACH ROW EXECUTE FUNCTION inventory.audit_stock_change();

CREATE OR REPLACE FUNCTION inventory.adjust_stock(p_product bigint,p_warehouse bigint,p_delta integer,p_remarks text DEFAULT NULL)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE iid bigint; new_qty integer; kind text;
BEGIN
 IF p_delta=0 THEN RAISE EXCEPTION 'Stock adjustment must be non-zero'; END IF;
 iid:=inventory.ensure_stock_row(p_product,p_warehouse);
 UPDATE inventory.stock SET quantity=quantity+p_delta,updated_at=now()
 WHERE inventory_id=iid AND quantity+p_delta>=0 RETURNING quantity INTO new_qty;
 IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient stock'; END IF;
 kind:=CASE WHEN p_delta>0 THEN 'STOCK_IN' ELSE 'STOCK_OUT' END;
 INSERT INTO inventory.stock_transactions(inventory_id,transaction_type,quantity,remarks)
 VALUES(iid,kind,abs(p_delta),p_remarks);
 RETURN new_qty;
END $$;

CREATE OR REPLACE FUNCTION inventory.transfer_stock(p_product bigint,p_source bigint,p_destination bigint,p_quantity integer,p_remarks text DEFAULT NULL)
RETURNS bigint LANGUAGE plpgsql AS $$
DECLARE src bigint; dst bigint; tid bigint;
BEGIN
 IF p_source=p_destination OR p_quantity<=0 THEN RAISE EXCEPTION 'Transfer requires different warehouses and positive quantity'; END IF;
 src:=inventory.ensure_stock_row(p_product,p_source); dst:=inventory.ensure_stock_row(p_product,p_destination);
 -- Lock stock rows in a stable order to reduce deadlock risk.
 PERFORM 1 FROM inventory.stock WHERE inventory_id IN (src,dst) ORDER BY inventory_id FOR UPDATE;
 UPDATE inventory.stock SET quantity=quantity-p_quantity,updated_at=now()
 WHERE inventory_id=src AND quantity>=p_quantity;
 IF NOT FOUND THEN RAISE EXCEPTION 'Insufficient source stock'; END IF;
 UPDATE inventory.stock SET quantity=quantity+p_quantity,updated_at=now() WHERE inventory_id=dst;
 INSERT INTO inventory.stock_transfers(product_id,source_warehouse_id,destination_warehouse_id,quantity)
 VALUES(p_product,p_source,p_destination,p_quantity) RETURNING transfer_id INTO tid;
 INSERT INTO inventory.stock_transactions(inventory_id,transaction_type,quantity,reference_id,remarks)
 VALUES(src,'TRANSFER_OUT',p_quantity,tid::text,p_remarks),(dst,'TRANSFER_IN',p_quantity,tid::text,p_remarks);
 RETURN tid;
END $$;

CREATE VIEW inventory.product_stock AS
 SELECT p.product_id,p.sku,p.product_name,p.unit_price,p.reorder_level,p.is_active,
 coalesce(sum(s.quantity),0)::bigint AS total_quantity,
 coalesce(sum(s.quantity*p.unit_price),0)::numeric(14,2) AS stock_value
 FROM inventory.products p LEFT JOIN inventory.stock s USING(product_id)
 GROUP BY p.product_id;
CREATE VIEW inventory.low_stock AS
 SELECT * FROM inventory.product_stock WHERE is_active AND total_quantity<=reorder_level;
CREATE INDEX products_name_trgm_idx ON inventory.products USING gin(product_name gin_trgm_ops);
CREATE INDEX products_category_idx ON inventory.products(category_id) WHERE is_active;
CREATE INDEX stock_warehouse_product_idx ON inventory.stock(warehouse_id,product_id);
CREATE INDEX stock_transactions_inventory_time_idx ON inventory.stock_transactions(inventory_id,created_at DESC);
CREATE INDEX stock_transactions_time_brin_idx ON inventory.stock_transactions USING brin(created_at);
CREATE INDEX warehouses_coordinates_gist_idx ON inventory.warehouses USING gist(coordinates);
CREATE INDEX products_sku_hash_idx ON inventory.products USING hash(sku);

-- Demonstration partitions; the default partition safely catches other dates.
CREATE TABLE inventory.stock_transactions_2025 PARTITION OF inventory.stock_transactions
 FOR VALUES FROM ('2025-01-01') TO ('2026-01-01');
CREATE TABLE inventory.stock_transactions_2026 PARTITION OF inventory.stock_transactions
 FOR VALUES FROM ('2026-01-01') TO ('2027-01-01');

CREATE TABLE lab.selection_rows(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, bucket integer NOT NULL, payload text NOT NULL);
CREATE INDEX lab_selection_bucket_idx ON lab.selection_rows(bucket);
CREATE TABLE lab.join_left(id bigint PRIMARY KEY, join_key integer NOT NULL, label text NOT NULL);
CREATE TABLE lab.join_right(id bigint PRIMARY KEY, join_key integer NOT NULL, label text NOT NULL);
CREATE TABLE lab.bitmap_demo(id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, status text NOT NULL, region text NOT NULL);
CREATE INDEX lab_bitmap_status_idx ON lab.bitmap_demo(status);
CREATE INDEX lab_bitmap_region_idx ON lab.bitmap_demo(region);

-- Create this LOGIN separately with a private local password before applying the schema.
GRANT CONNECT ON DATABASE stockbase TO stockbase_app;
GRANT USAGE ON SCHEMA inventory,lab,federation TO stockbase_app;
GRANT SELECT,INSERT,UPDATE ON ALL TABLES IN SCHEMA inventory TO stockbase_app;
GRANT SELECT ON inventory.audit_log TO stockbase_app;
REVOKE UPDATE,DELETE,TRUNCATE ON inventory.audit_log FROM stockbase_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON ALL TABLES IN SCHEMA lab TO stockbase_app;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA inventory,lab TO stockbase_app;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA inventory TO stockbase_app;
