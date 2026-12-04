\set ON_ERROR_STOP on
-- Optional least-privilege demonstration. Run as a PostgreSQL administrator.
-- No passwords are stored here; credentials belong in local environment configuration.
DO $$ BEGIN
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='stockbase_reader') THEN CREATE ROLE stockbase_reader NOLOGIN; END IF;
 IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname='stockbase_writer') THEN CREATE ROLE stockbase_writer NOLOGIN; END IF;
END $$;
GRANT USAGE ON SCHEMA inventory TO stockbase_reader,stockbase_writer;
GRANT SELECT ON ALL TABLES IN SCHEMA inventory TO stockbase_reader;
GRANT SELECT ON inventory.audit_log TO stockbase_app;
GRANT SELECT,INSERT,UPDATE ON inventory.products,inventory.stock,inventory.suppliers,inventory.categories,inventory.warehouses TO stockbase_writer;
GRANT EXECUTE ON FUNCTION inventory.adjust_stock(bigint,bigint,integer,text) TO stockbase_writer;
GRANT EXECUTE ON FUNCTION inventory.transfer_stock(bigint,bigint,bigint,integer,text) TO stockbase_writer;
REVOKE UPDATE,DELETE,TRUNCATE ON inventory.audit_log FROM PUBLIC;
