\set ON_ERROR_STOP on
INSERT INTO inventory.categories(category_name,description) VALUES
 ('Electronics','Electronic components and devices'),('Office','Office supplies'),('Safety','Personal protective equipment')
ON CONFLICT(category_name) DO NOTHING;
INSERT INTO inventory.suppliers(supplier_name,email,phone,address) VALUES
 ('Northstar Components','sales@northstar.example','+1-555-0101','1 Supply Lane'),
 ('Paper & Co','orders@paperco.example','+1-555-0102','2 Market Street'),
 ('SafeWork Supply','hello@safework.example','+1-555-0103','3 Factory Road')
ON CONFLICT DO NOTHING;
INSERT INTO inventory.warehouses(warehouse_name,location,coordinates,description) VALUES
 ('Central','Building A','(0,0)','Origin of the documented Cartesian warehouse layout'),
 ('East','Building B','(4,2)','Coordinate example; units are illustrative'),
 ('West','Building C','(-3,1)','Coordinate example; units are illustrative')
ON CONFLICT(warehouse_name) DO NOTHING;
INSERT INTO inventory.products(sku,product_name,category_id,supplier_id,description,unit_price,reorder_level)
SELECT v.sku,v.name,c.category_id,s.supplier_id,v.description,v.price,v.reorder
FROM (VALUES
 ('ELEC-100','USB-C Adapter','Electronics','Northstar Components','60W adapter',18.50::numeric,12),
 ('ELEC-200','Wireless Mouse','Electronics','Northstar Components','Optical mouse',24.00::numeric,10),
 ('OFF-100','A4 Paper Box','Office','Paper & Co','Five reams',32.75::numeric,8),
 ('SAFE-100','Safety Glasses','Safety','SafeWork Supply','Clear protective eyewear',7.25::numeric,20),
 ('OFF-200','Permanent Marker','Office','Paper & Co','Black marker pack',5.50::numeric,15)
) AS v(sku,name,category,supplier,description,price,reorder)
JOIN inventory.categories c ON c.category_name=v.category
JOIN inventory.suppliers s ON s.supplier_name=v.supplier
ON CONFLICT(sku) DO NOTHING;
INSERT INTO inventory.stock(product_id,warehouse_id,quantity)
SELECT p.product_id,w.warehouse_id,v.qty
FROM (VALUES
 ('ELEC-100','Central',40),('ELEC-100','East',8),('ELEC-200','Central',25),('ELEC-200','West',12),
 ('OFF-100','Central',18),('OFF-100','East',7),('SAFE-100','East',15),('SAFE-100','West',13),('OFF-200','Central',9)
) AS v(sku,warehouse,qty)
JOIN inventory.products p ON p.sku=v.sku JOIN inventory.warehouses w ON w.warehouse_name=v.warehouse
ON CONFLICT(product_id,warehouse_id) DO NOTHING;
