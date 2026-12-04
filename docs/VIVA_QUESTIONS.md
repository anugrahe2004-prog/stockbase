# Viva questions and concise answers

1. **Why PostgreSQL?** It provides transactions, declarative partitioning, PL/pgSQL, XML, geometric types, GiST and FDW needed for this project.
2. **What problem does StockBase solve?** It tracks products, warehouse balances, stock movements, transfers and replenishment alerts.
3. **What is the primary key of stock?** A generated inventory ID, with a unique product/warehouse pair as a candidate key.
4. **Why is the design normalized?** Product, supplier, category, warehouse and stock facts are stored separately to reduce update anomalies.
5. **How is low stock defined?** Sum a product's available quantities across all warehouses and compare with its reorder level.
6. **Why use NUMERIC for money?** It provides exact decimal arithmetic for prices and valuations.
7. **What is an index?** A data structure that can reduce row search work for matching access patterns.
8. **What is the difference between B-tree and hash?** B-tree supports equality and ordered/range access; hash supports equality lookup.
9. **Can a sequential scan be better?** Yes, for small tables or queries returning a large fraction of rows.
10. **What does EXPLAIN cost mean?** A planner estimate in abstract cost units, not elapsed milliseconds.
11. **What does EXPLAIN ANALYZE add?** It executes the query and reports observed rows and timings along with its plan.
12. **What is a selection?** A relational operation that filters rows using a predicate.
13. **What is a join?** An operation that combines matching rows from relations.
14. **When might PostgreSQL use a hash join?** Often when joining substantial unsorted inputs by equality key.
15. **When might it use nested loops?** Often when the outer input is small and inner lookups are cheap.
16. **What is relational algebra optimization?** Rewriting equivalent operations, such as pushing filters nearer to their inputs, to reduce work.
17. **Why can planner choices change?** Data size, statistics, selectivity, indexes, configuration, cache and hardware influence costs.
18. **What is a bitmap scan?** PostgreSQL combines row locations from indexes into a bitmap and visits matching table pages.
19. **Does PostgreSQL have a bitmap index type?** No; it has bitmap scans over other index types.
20. **What is a Bloom filter?** A compact probabilistic membership structure that can have false positives but not false negatives under normal use.
21. **Is PostgreSQL bloom installed by default?** It may be available as an optional extension; StockBase detects availability.
22. **What is a spatial index used for here?** GiST helps order illustrative warehouse points by Cartesian distance.
23. **Are warehouse coordinates geographic?** No, they are documented Cartesian example points.
24. **What is SQL injection?** Treating untrusted input as executable SQL syntax.
25. **How does StockBase prevent it?** It binds values through Psycopg placeholders and keeps SQL choices allow-listed.
26. **What is discretionary access control?** Object owners grant and revoke permissions on database objects.
27. **What is role-based access control?** Privileges are assigned to roles and granted to users or other roles.
28. **What does the role script demonstrate?** Separate reader/writer privileges and execution of stock routines; it is an educational setup, not production policy.
29. **What is partition pruning?** The planner excludes partitions whose key ranges cannot match a query predicate.
30. **Why include the timestamp in a partitioned table primary key?** PostgreSQL requires partition keys in unique constraints on partitioned tables.
31. **What is a default partition for?** It safely holds rows not matched by explicit partition bounds.
32. **What is parallel query processing?** PostgreSQL may split eligible work across workers when cost and server settings permit.
33. **Does every StockBase query use workers?** No; small queries often do not benefit, and worker use is not guaranteed.
34. **What does postgres_fdw provide?** Foreign tables can expose rows from another PostgreSQL server through SQL.
35. **Is StockBase federation ready out of the box?** No; it detects capability, but remote credentials and foreign tables need setup.
36. **Does StockBase support distributed transactions?** No cross-node two-phase commit is configured; operational writes are centralized.
37. **What is distribution transparency?** Applications can access distributed data without handling each location explicitly; FDW can provide some query transparency after configuration.
38. **How does the XML import work?** Safe lxml parsing and XSD validation precede PostgreSQL XML storage and XMLTABLE row extraction.
39. **What is XSD?** An XML Schema Definition that describes valid document structure and data types.
40. **XPath versus XQuery?** XPath selects nodes or values; XQuery is a richer XML query language. PostgreSQL offers XPath/XMLTABLE, not XQuery.
41. **What is XMLTABLE?** It maps XML nodes and values into a relational row/column result.
42. **Why keep the original catalog XML?** It preserves the validated source document alongside imported product rows.
43. **What does ACID mean?** Atomicity, consistency, isolation and durability.
44. **How is a stock transfer atomic?** One database function performs both balance changes and ledger inserts in a transaction; errors roll it back.
45. **Why lock stock rows?** To prevent concurrent operations from spending the same available units.
46. **Why lock in stable ID order?** It lowers the chance that opposing transfers deadlock on the same pair of rows.
47. **What is MVCC?** PostgreSQL's multiversion concurrency control lets readers observe snapshots while writes create row versions.
48. **How does the audit trail work?** An AFTER trigger records old/new quantities and actor when a stock row changes.
49. **What is a stored procedure/function used for here?** It puts checked stock mutation logic in the database so all callers share transaction rules.
50. **What are current project limitations?** One primary, no distributed commit, optional extensions, no XQuery, hardware-dependent plans and a single documented catalog format.
