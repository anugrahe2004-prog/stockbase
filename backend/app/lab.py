from fastapi import APIRouter, HTTPException

from .db import connect

router = APIRouter(prefix="/api/lab", tags=["DBMS Lab"])


@router.get("/capabilities")
def capabilities():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT name,default_version,installed_version FROM pg_available_extensions WHERE name IN ('bloom','pg_trgm','btree_gist') ORDER BY name")
        extensions = cur.fetchall()
        cur.execute("SELECT current_setting('max_parallel_workers_per_gather') AS max_parallel_workers_per_gather")
        return {"extensions": extensions, "settings": cur.fetchone(), "notes": ["Bitmap scans combine ordinary indexes; PostgreSQL has no standalone bitmap index type.", "PostgreSQL supports XPath and XMLTABLE, not XQuery.", "Parallel workers and optional extensions depend on local configuration."]}


@router.get("/query-plan")
def query_plan(kind: str = "product-search", value: str = "ELEC"):
    allowed = {
        "product-search": ("SELECT product_id,sku,product_name FROM inventory.products WHERE sku ILIKE %s OR product_name ILIKE %s", (f"%{value}%", f"%{value}%")),
        "warehouse-join": ("SELECT w.warehouse_name,p.sku,i.quantity FROM inventory.stock i JOIN inventory.warehouses w USING(warehouse_id) JOIN inventory.products p USING(product_id) WHERE w.warehouse_name ILIKE %s", (f"%{value}%",)),
        "partition-history": ("SELECT transaction_id,transaction_type,quantity FROM inventory.stock_transactions WHERE created_at >= now()-interval '30 days'", ()),
    }
    if kind not in allowed: raise HTTPException(400, "Choose product-search, warehouse-join, or partition-history")
    sql, params = allowed[kind]
    with connect() as conn, conn.cursor() as cur:
        cur.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) " + sql, params)
        plan = cur.fetchone()["QUERY PLAN"][0]
        cur.execute(sql, params)
        return {"kind": kind, "plan": plan, "row_count": len(cur.fetchall()), "sql": sql}


@router.post("/seed-experiments")
def seed_experiments(rows: int = 10000):
    rows = max(100, min(rows, 100000))
    with connect() as conn, conn.cursor() as cur:
        for sql in [
            "INSERT INTO lab.selection_rows(bucket,payload) SELECT n%%100,md5(n::text) FROM generate_series(1,%s) n",
            "INSERT INTO lab.join_left(id,join_key,label) SELECT n,n%%100,'L-'||n FROM generate_series(1,%s) n ON CONFLICT DO NOTHING",
            "INSERT INTO lab.join_right(id,join_key,label) SELECT n,n%%100,'R-'||n FROM generate_series(1,%s) n ON CONFLICT DO NOTHING",
            "INSERT INTO lab.bitmap_demo(status,region) SELECT CASE WHEN n%%5=0 THEN 'LOW' ELSE 'OK' END,CASE WHEN n%%3=0 THEN 'EAST' ELSE 'WEST' END FROM generate_series(1,%s) n",
        ]: cur.execute(sql, (rows,))
        cur.execute("ANALYZE lab.selection_rows; ANALYZE lab.join_left; ANALYZE lab.join_right; ANALYZE lab.bitmap_demo")
    return {"inserted_per_table": rows}


@router.get("/selection")
def selection(bucket: int = 7):
    with connect() as conn, conn.cursor() as cur:
        results = {}
        for label, force_seq in [("planner-default", False), ("sequential-scan-experiment", True)]:
            cur.execute("BEGIN")
            if force_seq: cur.execute("SET LOCAL enable_indexscan=off; SET LOCAL enable_bitmapscan=off")
            cur.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM lab.selection_rows WHERE bucket=%s", (bucket,))
            results[label] = cur.fetchone()["QUERY PLAN"][0]
            cur.execute("ROLLBACK")
        return {"bucket": bucket, "plans": results, "note": "Local planner timings vary with hardware and cache state."}


@router.get("/joins")
def joins():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT l.id,l.label,r.label FROM lab.join_left l JOIN lab.join_right r USING(join_key) WHERE l.id<=500")
        plan = cur.fetchone()["QUERY PLAN"][0]
        cur.execute("SELECT count(*) AS joined_rows FROM lab.join_left l JOIN lab.join_right r USING(join_key) WHERE l.id<=500")
        return {"plan": plan, "result": cur.fetchone(), "note": "PostgreSQL chooses join algorithms based on statistics and settings."}


@router.get("/bitmap")
def bitmap():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("EXPLAIN (ANALYZE, BUFFERS, FORMAT JSON) SELECT * FROM lab.bitmap_demo WHERE status='LOW' AND region='EAST'")
        plan = cur.fetchone()["QUERY PLAN"][0]
        cur.execute("SELECT count(*) AS matches FROM lab.bitmap_demo WHERE status='LOW' AND region='EAST'")
        return {"plan": plan, "result": cur.fetchone(), "note": "Bitmap scan over ordinary indexes, not a bitmap index."}


@router.get("/xml")
def xml_demo():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("WITH d AS (SELECT XMLPARSE(DOCUMENT '<catalog><item sku=\"SKU-DEMO\"/></catalog>') AS data) SELECT xpath('/catalog/item/@sku',data) AS xpath_result,(SELECT count(*) FROM XMLTABLE('/catalog/item' PASSING data COLUMNS sku text PATH '@sku')) AS xmltable_rows FROM d")
        return cur.fetchone()


@router.get("/partitions")
def partitions():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT inhrelid::regclass::text AS partition FROM pg_inherits WHERE inhparent='inventory.stock_transactions'::regclass ORDER BY 1")
        return cur.fetchall()


@router.get("/federation")
def federation_status():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT EXISTS(SELECT 1 FROM pg_extension WHERE extname='postgres_fdw') AS fdw_available")
        available = cur.fetchone()["fdw_available"]
        cur.execute("SELECT count(*) AS foreign_tables FROM information_schema.foreign_tables WHERE foreign_table_schema='federation'")
        count = cur.fetchone()["foreign_tables"]
    return {"fdw_available": available, "foreign_tables": count, "status": "Configured" if count else "Not configured", "note": "Federation needs a separately configured remote PostgreSQL node."}
