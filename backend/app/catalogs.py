from fastapi import APIRouter, File, HTTPException, UploadFile
from lxml import etree

from .db import connect

router = APIRouter(prefix="/api/catalogs", tags=["Supplier catalogs"])
XSD = etree.XMLSchema(etree.fromstring(b'''<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">
 <xs:element name="catalog"><xs:complexType><xs:sequence><xs:element name="item" minOccurs="1" maxOccurs="unbounded"><xs:complexType><xs:sequence><xs:element name="name" type="xs:string"/><xs:element name="price" type="xs:decimal"/></xs:sequence><xs:attribute name="sku" type="xs:string" use="required"/></xs:complexType></xs:element></xs:sequence></xs:complexType></xs:element></xs:schema>'''))


@router.post("")
async def import_catalog(supplier_id: int, file: UploadFile = File(...)):
    raw = await file.read(2_000_001)
    if len(raw) > 2_000_000: raise HTTPException(413, "Catalog must be at most 2 MB")
    try:
        parser = etree.XMLParser(resolve_entities=False, no_network=True, load_dtd=False, huge_tree=False)
        root = etree.fromstring(raw, parser)
        XSD.assertValid(root)
        xml_text = etree.tostring(root, encoding="unicode")
    except (etree.XMLSyntaxError, etree.DocumentInvalid) as exc:
        raise HTTPException(422, "Invalid XML catalog; expected catalog/item with sku, name and price") from exc
    with connect() as conn, conn.cursor() as cur:
        try:
            cur.execute("SELECT inventory.import_catalog(%s,%s,%s::xml) AS imported_product_count", (supplier_id, file.filename or "catalog.xml", xml_text))
            return cur.fetchone()
        except Exception as exc:
            raise HTTPException(422, "Catalog could not be imported; check supplier and duplicate product data") from exc


@router.get("")
def list_catalogs():
    with connect() as conn, conn.cursor() as cur:
        cur.execute("SELECT catalog_id,supplier_id,catalog_name,validation_status,imported_product_count,uploaded_at,imported_at FROM inventory.supplier_catalogs ORDER BY uploaded_at DESC")
        return cur.fetchall()
