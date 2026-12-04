# StockBase

StockBase is a local-first PostgreSQL inventory application and ADBMS lab. The repository contains database scripts and sample data; each teammate creates a **separate local database** from those same files. This keeps credentials private and lets everyone work without depending on a database host that may be offline. Git does not share live database contents or a running PostgreSQL service.

## Requirements

- Windows 10/11, Python 3.10+, Node.js 20+, npm.
- PostgreSQL 14+ installed locally with `psql` and `pg_isready` on PATH, **or** Docker Desktop with Compose.
- Git.

## 1. Clone and configure

```powershell
git clone <your-team-repository-url>
cd adms
Copy-Item .env.example .env
```

Edit `.env` and set `DATABASE_URL` to the local account and database created below. Never commit `.env`; `.gitignore` excludes it. Teammates should create the same database name and run the same migration and seed scripts independently. Do not share the PostgreSQL superuser password in Git or chat.

## 2A. Use your installed PostgreSQL

Open a new PowerShell window after updating PATH, then check `psql --version` and `pg_isready`. Start the PostgreSQL Windows service if it is stopped (Services → the PostgreSQL service).

Create the project database as a PostgreSQL administrator. Replace `postgres` if you use another admin role; `psql` asks for its password:

```powershell
psql -U postgres -h localhost -d postgres
```

At the `postgres=#` prompt, run:

```sql
CREATE DATABASE stockbase OWNER postgres;
CREATE ROLE stockbase_app LOGIN PASSWORD 'choose-a-local-password';
\q
```

Apply `001_schema.sql` as the administrator, connected to the `stockbase` database; it creates the schemas and installs privileges for the `stockbase_app` login. Set `.env` to use the password you chose:

```powershell
psql -U postgres -h localhost -d stockbase -v ON_ERROR_STOP=1 -f database/001_schema.sql
psql "$env:DATABASE_URL" -v ON_ERROR_STOP=1 -f database/002_seed.sql
psql -U postgres -h localhost -d stockbase -v ON_ERROR_STOP=1 -f database/004_catalogs.sql
psql -U postgres -h localhost -d stockbase -v ON_ERROR_STOP=1 -f database/006_views.sql
```

In `.env`, use `DATABASE_URL=postgresql://stockbase_app:your-local-password@localhost:5432/stockbase` for this local setup. The seed file uses that app connection; schema functions and views are created by the administrator because the app role has no schema-creation privilege.

The application connects as the restricted `stockbase_app` role. For the classroom security role exercise, connect as an administrator and run `database/003_security.sql` separately. `database/005_future_partition.sql` documents the yearly partition command.

## 2B. Alternative: Docker PostgreSQL

Docker Compose starts PostgreSQL 16, creates the app role, project database and sample data on the **first** volume creation, and exposes it at host port 5433 (container port 5432) to avoid conflicting with a locally installed PostgreSQL server. The Compose admin password and demo app password are only for local coursework; change them for any shared or exposed deployment. Use `postgresql://stockbase_app:stockbase_dev@localhost:5433/stockbase` as the Docker `.env` database URL.

```powershell
docker compose up -d db
docker compose ps
```

Initialization scripts run only when the data volume is empty. To intentionally recreate the local sample database, use `docker compose down -v` (this deletes the Docker database volume). Don’t do that if you need to keep its data.

## 3. Start the API

In PowerShell window 1:

```powershell
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
py -m pip install -r backend/requirements.txt
py -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

API docs: <http://localhost:8000/docs>. Check `http://localhost:8000/api/health` reports `ok` before using the UI.

## 4. Start the frontend

In PowerShell window 2:

```powershell
cd frontend
npm install
npm run dev
```

Open <http://localhost:5173>. The frontend reads from `http://localhost:8000/api` by default. Set `VITE_API_URL` when using a different API address.

## Database scripts and sample data

Apply SQL files in numeric order. `001_schema.sql` creates normalized inventory objects, transaction-safe routines, audit trigger, indexes, partitioned transaction ledger, views and isolated lab tables. `002_seed.sql` inserts deterministic demonstration entities and inventory. `004_catalogs.sql` installs the XML import function. `006_views.sql` adds warehouse valuation and BRIN index. Seed inserts are safe to rerun. Schema creation is intended for a fresh project database; it is not a general-purpose migration system.

## Features

- **Inventory:** dashboard aggregates, product search, suppliers and categories in reference data, warehouse stock, stock receipt/issue, atomic warehouse transfers, transaction history, trigger audit, low-stock reporting, coordinate nearest-warehouse lookup, XML catalog import.
- **DBMS Lab:** EXPLAIN ANALYZE plans, isolated selection scan experiment, optimizer-chosen join, bitmap scan, partition list, extension capability detection, XPath/XMLTABLE, and optional FDW status.
- **Important PostgreSQL limits:** PostgreSQL uses bitmap scans over ordinary indexes rather than a standalone bitmap-index type. It implements XPath/XMLTABLE but not XQuery. Bloom and postgres_fdw are optional. The starter federation page reports configuration but does not configure a remote node or distributed commit protocol. Query timings and parallel workers depend on server data, settings and hardware.

## Team database workflow

The checked-in SQL and sample data are the reproducible source for every teammate. Each teammate runs the same setup locally and commits database changes as SQL migrations or seed updates. If the team needs one live shared database, provision a team-approved PostgreSQL host separately, create a least-privilege app role, and distribute credentials through a private secrets channel; set each developer’s local `DATABASE_URL` to that host. Do not expose a database port publicly or store credentials in the repository. This app remains single-primary and does not configure remote federation or distributed transactions automatically.

## Troubleshooting

- `psql is not recognized`: add PostgreSQL's `bin` folder (often `C:\Program Files\PostgreSQL\16\bin`) to PATH and open a new terminal.
- Connection refused: start the PostgreSQL service or `docker compose up -d db`; check port 5432 and `.env`.
- `permission denied to create extension`: install database as administrator; `pg_trgm`/`btree_gist` are normally bundled with PostgreSQL.
- Frontend says database unavailable: start the backend, check `/api/health`, then refresh.
- Port already in use: change the service port and the matching `DATABASE_URL`/Compose mapping.

## Learning path

Study in this order: normalized schema and constraints → parameterized API queries → stock transactions and audit trigger → indexes and EXPLAIN → partitioning → query processing lab → XML import → role permissions → optional federation and limitations. See [`docs/LEARNING_GUIDE.md`](docs/LEARNING_GUIDE.md), [`docs/SYLLABUS_MAPPING.md`](docs/SYLLABUS_MAPPING.md), [`docs/SQL_REFERENCE.md`](docs/SQL_REFERENCE.md), [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md), [`docs/WALKTHROUGH.md`](docs/WALKTHROUGH.md), [`docs/frontend.md`](docs/frontend.md), [`docs/DEMO_GUIDE.md`](docs/DEMO_GUIDE.md), [`docs/VIVA_QUESTIONS.md`](docs/VIVA_QUESTIONS.md), [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md).
