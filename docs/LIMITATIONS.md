# Known limitations

- Operational inventory is centralized on one PostgreSQL primary. Each Git clone uses its own local database unless a team separately provisions a private host.
- Git shares SQL source and seed data, not a live PostgreSQL database or the local database's later changes.
- Optional `postgres_fdw` reporting is only status-detected. No remote server, credentials, foreign-table mapping, retry policy or distributed commit is configured.
- No two-phase commit, distributed concurrency control, replication or distributed write workflow is implemented.
- PostgreSQL does not offer a standalone bitmap index; lab bitmap scans use ordinary indexes. Bloom index support depends on the optional extension.
- PostgreSQL XML includes XPath and XMLTABLE, not XQuery. BaseX/native XML database work is optional and not included.
- Catalog import supports one small documented XML format, validates its XSD in the API, caps upload size at 2 MB, and skips duplicate SKUs. Supplier-specific mapping, category reconciliation and price update rules are not implemented.
- The demonstration Cartesian warehouse points do not represent geographic coordinates or real-world distances.
- Query plans, planner costs, timing, cache hits, selected join algorithm and parallel worker use depend on data volume, statistics, PostgreSQL configuration, hardware and load. Do not claim a fixed benchmark result.
- The application gives the demo API role broad access appropriate to a local classroom. The optional reader/writer role script is a teaching aid; production owner, migration and application roles should be separated and credentials rotated.
- Partition history includes a default partition; create yearly partitions ahead of time for best pruning. The script in `database/005_future_partition.sql` is a manual maintenance step.
- The sample database and schema files target a fresh project database. They are not a complete versioned migration/rollback framework.
- Automated PostgreSQL integration tests and measured benchmark results have not been executed in this environment yet.
