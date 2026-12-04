from contextlib import asynccontextmanager
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from .config import settings
from .db import connect
from .lab import router as lab_router
from .catalogs import router as catalog_router


@asynccontextmanager
async def lifespan(_: FastAPI):
    yield


app = FastAPI(title="StockBase API", version="0.1.0", lifespan=lifespan)
app.add_middleware(CORSMiddleware, allow_origins=list({settings.frontend_origin, "http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:5174", "http://127.0.0.1:5174"}), allow_methods=["*"], allow_headers=["*"])
app.include_router(lab_router)
app.include_router(catalog_router)


class ProductCreate(BaseModel):
    sku: str = Field(min_length=1, max_length=80)
    product_name: str = Field(min_length=1, max_length=200)
    category_id: int | None = None
    supplier_id: int | None = None
    description: str | None = None
    unit_price: float = Field(ge=0)
    reorder_level: int = Field(default=0, ge=0)


class StockChange(BaseModel):
    product_id: int
    warehouse_id: int
    quantity: int = Field(gt=0)
    remarks: str | None = None


class Transfer(BaseModel):
    product_id: int
    source_warehouse_id: int
    destination_warehouse_id: int
    quantity: int = Field(gt=0)
    remarks: str | None = None


@app.get("/api/health")
def health():
    try:
        with connect() as conn, conn.cursor() as cur:
            cur.execute("SELECT current_database() AS database, current_timestamp AS checked_at")
            return {"status": "ok", "database": cur.fetchone()}
    except Exception as exc:
        raise HTTPException(503, detail="Database unavailable; check DATABASE_URL and initialize the database") from exc


@app.get("/api/dashboard")
def dashboard():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("""SELECT count(*) FILTER (WHERE is_active) AS active_products,
            coalesce(sum(total_quantity) FILTER (WHERE is_active),0) AS total_units,
            coalesce(sum(stock_value) FILTER (WHERE is_active),0) AS inventory_value,
            (SELECT count(*) FROM inventory.warehouses) AS warehouses,
            (SELECT count(*) FROM inventory.low_stock) AS low_stock_products
            FROM inventory.product_stock""")
        metrics = cur.fetchone()
        cur.execute("""SELECT st.transaction_id,st.transaction_type,st.quantity,st.created_at,
            p.sku,p.product_name,w.warehouse_name
            FROM inventory.stock_transactions st JOIN inventory.stock i USING(inventory_id)
            JOIN inventory.products p USING(product_id) JOIN inventory.warehouses w USING(warehouse_id)
            ORDER BY st.created_at DESC LIMIT 8""")
        recent = cur.fetchall()
        cur.execute("""SELECT w.warehouse_name,coalesce(sum(i.quantity),0) AS units
            FROM inventory.warehouses w LEFT JOIN inventory.stock i USING(warehouse_id)
            GROUP BY w.warehouse_id ORDER BY w.warehouse_name""")
        by_warehouse = cur.fetchall()
        return {"metrics": metrics, "recent": recent, "by_warehouse": by_warehouse}


@app.get("/api/products")
def products(search: Annotated[str | None, Query(max_length=100)] = None, category_id: int | None = None, supplier_id: int | None = None):
    sql = """SELECT p.product_id,p.sku,p.product_name,p.category_id,c.category_name,p.supplier_id,s.supplier_name,
        p.unit_price,p.reorder_level,p.is_active,coalesce(sum(i.quantity),0)::bigint AS total_quantity
        FROM inventory.products p LEFT JOIN inventory.categories c USING(category_id)
        LEFT JOIN inventory.suppliers s USING(supplier_id) LEFT JOIN inventory.stock i USING(product_id)
        WHERE (%s::text IS NULL OR p.product_name ILIKE '%%' || %s::text || '%%' OR p.sku ILIKE '%%' || %s::text || '%%')
        AND (%s::bigint IS NULL OR p.category_id=%s::bigint) AND (%s::bigint IS NULL OR p.supplier_id=%s::bigint)
        GROUP BY p.product_id,c.category_name,s.supplier_name ORDER BY p.product_name LIMIT 250"""
    with connect() as conn, conn.cursor() as cur:
        cur.execute(sql, (search, search, search, category_id, category_id, supplier_id, supplier_id))
        return cur.fetchall()


@app.patch("/api/products/{product_id}/deactivate")
def deactivate_product(product_id: int):
    with connect() as conn, conn.cursor() as cur:
        cur.execute("UPDATE inventory.products SET is_active=false WHERE product_id=%s RETURNING product_id,is_active", (product_id,))
        row = cur.fetchone()
        if row is None: raise HTTPException(404, "Product not found")
        return row


@app.get("/api/suppliers")
def suppliers():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT supplier_id,supplier_name,email,phone,address,created_at FROM inventory.suppliers ORDER BY supplier_name")
        return cur.fetchall()


@app.post("/api/suppliers", status_code=201)
def create_supplier(body: dict):
    name = str(body.get("supplier_name", "")).strip()
    if not name or len(name) > 200: raise HTTPException(422, "supplier_name is required (max 200 characters)")
    with connect() as conn, conn.cursor() as cur:
        cur.execute("INSERT INTO inventory.suppliers(supplier_name,email,phone,address) VALUES(%s,%s,%s,%s) RETURNING supplier_id,supplier_name",
                    (name, body.get("email"), body.get("phone"), body.get("address")))
        return cur.fetchone()


@app.get("/api/categories")
def categories():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT category_id,category_name,description FROM inventory.categories ORDER BY category_name")
        return cur.fetchall()


@app.post("/api/categories", status_code=201)
def create_category(body: dict):
    name = str(body.get("category_name", "")).strip()
    if not name or len(name) > 150: raise HTTPException(422, "category_name is required (max 150 characters)")
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("INSERT INTO inventory.categories(category_name,description) VALUES(%s,%s) RETURNING category_id,category_name",
                        (name, body.get("description")))
            return cur.fetchone()
        except Exception as exc: raise HTTPException(409, "Category already exists or could not be created") from exc


@app.get("/api/warehouses")
def warehouses():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT warehouse_id,warehouse_name,location,coordinates::text AS coordinates,description,created_at FROM inventory.warehouses ORDER BY warehouse_name")
        return cur.fetchall()


@app.post("/api/warehouses", status_code=201)
def create_warehouse(body: dict):
    try:
        name = str(body["warehouse_name"]).strip(); location = str(body["location"]).strip()
        x = float(body["x"]); y = float(body["y"])
        if not name or not location: raise ValueError()
    except (KeyError, TypeError, ValueError): raise HTTPException(422, "warehouse_name, location, x and y are required")
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("INSERT INTO inventory.warehouses(warehouse_name,location,coordinates,description) VALUES(%s,%s,point(%s,%s),%s) RETURNING warehouse_id,warehouse_name",
                        (name, location, x, y, body.get("description")))
            return cur.fetchone()
        except Exception as exc: raise HTTPException(409, "Warehouse could not be created") from exc


@app.post("/api/products", status_code=201)
def create_product(body: ProductCreate):
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("""INSERT INTO inventory.products(sku,product_name,category_id,supplier_id,description,unit_price,reorder_level)
                VALUES(%s,%s,%s,%s,%s,%s,%s) RETURNING product_id""",
                (body.sku, body.product_name, body.category_id, body.supplier_id, body.description, body.unit_price, body.reorder_level))
            return cur.fetchone()
        except Exception as exc:
            raise HTTPException(409, "Could not create product; check SKU and references") from exc


@app.get("/api/reference")
def reference():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT category_id,category_name FROM inventory.categories ORDER BY category_name")
        categories = cur.fetchall()
        cur.execute("SELECT supplier_id,supplier_name FROM inventory.suppliers ORDER BY supplier_name")
        suppliers = cur.fetchall()
        cur.execute("SELECT warehouse_id,warehouse_name,location,coordinates::text AS coordinates FROM inventory.warehouses ORDER BY warehouse_name")
        warehouses = cur.fetchall()
        return {"categories": categories, "suppliers": suppliers, "warehouses": warehouses}


@app.get("/api/stock")
def stock():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("""SELECT i.inventory_id,p.product_id,p.sku,p.product_name,w.warehouse_id,w.warehouse_name,i.quantity,i.updated_at,
            (i.quantity<=p.reorder_level) AS low_stock FROM inventory.stock i
            JOIN inventory.products p USING(product_id) JOIN inventory.warehouses w USING(warehouse_id)
            ORDER BY p.product_name,w.warehouse_name""")
        return cur.fetchall()


@app.post("/api/stock/in")
def stock_in(body: StockChange):
    return _adjust(body, body.quantity)


@app.post("/api/stock/out")
def stock_out(body: StockChange):
    return _adjust(body, -body.quantity)


def _adjust(body: StockChange, delta: int):
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("SELECT inventory.adjust_stock(%s,%s,%s,%s) AS quantity", (body.product_id, body.warehouse_id, delta, body.remarks))
            return cur.fetchone()
        except Exception as exc:
            raise HTTPException(409, "Stock operation failed; verify the item and available quantity") from exc


@app.post("/api/stock/transfer", status_code=201)
def transfer(body: Transfer):
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("SELECT inventory.transfer_stock(%s,%s,%s,%s,%s) AS transfer_id",
                (body.product_id, body.source_warehouse_id, body.destination_warehouse_id, body.quantity, body.remarks))
            return cur.fetchone()
        except Exception as exc:
            raise HTTPException(409, "Transfer failed; check warehouse selection and source stock") from exc


@app.get("/api/history")
def history():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("""SELECT t.transaction_id,t.transaction_type,t.quantity,t.reference_id,t.remarks,t.created_at,
            p.sku,p.product_name,w.warehouse_name FROM inventory.stock_transactions t
            JOIN inventory.stock i USING(inventory_id) JOIN inventory.products p USING(product_id)
            JOIN inventory.warehouses w USING(warehouse_id) ORDER BY t.created_at DESC LIMIT 200""")
        return cur.fetchall()


@app.get("/api/audit")
def audit():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("""SELECT a.audit_id,a.operation_type,a.old_quantity,a.new_quantity,a.changed_by,a.changed_at,
            p.sku,p.product_name,w.warehouse_name FROM inventory.audit_log a JOIN inventory.stock i USING(inventory_id)
            JOIN inventory.products p USING(product_id) JOIN inventory.warehouses w USING(warehouse_id)
            ORDER BY a.changed_at DESC LIMIT 200""")
        return cur.fetchall()


@app.get("/api/reports/low-stock")
def low_stock():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT product_id,sku,product_name,reorder_level,total_quantity FROM inventory.low_stock ORDER BY product_name")
        return cur.fetchall()


@app.get("/api/reports/nearby")
def nearby(x: float = 0, y: float = 0, limit: int = 8):
    with connect() as conn, conn.cursor() as cur:
        cur.execute("""SELECT warehouse_id,warehouse_name,location,coordinates::text AS coordinates,
            coordinates <-> point(%s,%s) AS distance FROM inventory.warehouses
            ORDER BY coordinates <-> point(%s,%s) LIMIT %s""", (x,y,x,y,max(1,min(limit,50))))
        return cur.fetchall()
