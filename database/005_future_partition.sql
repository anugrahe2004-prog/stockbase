\set ON_ERROR_STOP on
-- Usage: psql "$DATABASE_URL" -v year=2027 -f database/005_future_partition.sql
-- Run once per year before the next calendar year begins.
SELECT format('CREATE TABLE IF NOT EXISTS inventory.stock_transactions_%s PARTITION OF inventory.stock_transactions FOR VALUES FROM (%L) TO (%L)',
 :year, :year || '-01-01', (:year::integer + 1)::text || '-01-01')\gexec
