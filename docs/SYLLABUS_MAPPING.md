# Syllabus mapping

| Module | Syllabus topic | Status | Application feature | Database object / file | Lab | Verification | Limitation |
|---|---|---|---|---|---|---|---|
| 1 Query processing | B-tree/hash/GiST indexes | Operationally implemented | Product/category/location lookups | `products_*`, `warehouses_coordinates_gist_idx`; `database/001_schema.sql` | Capability and plans | EXPLAIN in `/api/lab/query-plan` | Small sample may favor sequential scan |
| 1 | Selection algorithms and cost | Experimentally demonstrated | Product search | `lab.selection_rows`; `backend/app/lab.py` | Planner/default vs scan experiment | Observed cost is hardware/cache dependent |
| 1 | Join algorithms and cost | Experimentally demonstrated | Dashboard/report joins | Operational stock joins | `/api/lab/joins` | PostgreSQL chooses the algorithm |
| 1 | Relational expression optimization | Experimentally demonstrated | Product search and report SQL | API query text | Plan inspection | No standalone algebra rewrite visualizer |
| 2 Security | Threats, controls, DBA | Theoretically explained | Deployment and setup guidance | README / limitations | Security workspace | DBA operations require admin account |
| 2 | DAC/RBAC | Experimentally demonstrated | Reader/writer role exercise | `database/003_security.sql` | Security workspace | Role script must be run by administrator |
| 2 | SQL injection prevention | Operationally implemented | Search and mutation API | Bound Psycopg placeholders | Security workspace | Keep future dynamic SQL allow-listed |
| 3 Architectures | Centralized/client-server | Operationally implemented | React → API → PostgreSQL | `docs/ARCHITECTURE.md` | Architecture page | One primary database |
| 3 | Partitioning | Operationally implemented | Stock movement history | `stock_transactions` range partitions | Partition list/plan | Future partitions need yearly maintenance; default catches overflow |
| 3 | Replication/parallel hardware | Theoretically explained | N/A | Limitations doc | Capability view | Not configured by default |
| 3 | Parallel query processing | Incomplete | PostgreSQL may use workers on suitable larger queries | Server settings | Capability reporting | No forced/fabricated worker claim |
| 4 Advanced indexing | Bloom filter and index | Optional unavailable | N/A | Detected in `/api/lab/capabilities` | Extension capability check | Bloom extension may not be installed |
| 4 | Bitmap indexes/scans | Experimentally demonstrated | Multi-column lab filtering | Lab ordinary indexes | `/api/lab/bitmap` | PostgreSQL bitmap scan is not bitmap index |
| 4 | Spatial indexing | Operationally implemented | Nearest warehouse | POINT + GiST index | Warehouse page | Cartesian illustrative units, not geographic distance |
| 4 Distributed systems | FDW / distribution transparency | Optional unavailable | Status detection | `federation` schema | Distributed page | Remote node and credentials not provisioned |
| 4 | Distributed transactions/commit | Theoretically explained | N/A | Limitations doc | Distributed page | No two-phase commit configured |
| 5 Semi-structured | XML/XSD | Operationally implemented | Supplier catalog validation | `backend/app/catalogs.py` | XML page | One documented catalog format |
| 5 | XPath/XMLTABLE | Operationally implemented | Catalog import/query | `database/004_catalogs.sql` | `/api/lab/xml` | PostgreSQL has no XQuery |
| 5 | Native XML DB / XQuery | Optional unavailable | N/A | Limitations doc | Notes | BaseX not included |
| Additional | ACID, locks, triggers, routines | Operationally implemented | Stock operations/transfers | `adjust_stock`, `transfer_stock`, trigger | Transactions page | One primary node |

The API paths listed above are the implementation files; the database files contain the corresponding schema, seed, optional security and XML routines. Automated integration tests are not yet implemented or run.
