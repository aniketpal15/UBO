<div align="center">

# UBO Registry

**A multi-tenant platform for corporate KYB intake, ownership analysis, compliance review, and audit-ready reporting.**

UBO Registry combines a Next.js web application, a FastAPI service, PostgreSQL, Neo4j, and supporting infrastructure. Compliance teams can register entities, explore ownership relationships, resolve ultimate beneficial owners (UBOs), review screening and risk signals, manage cases, and export dossiers.

[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](apps/web)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.13-009688?style=for-the-badge&logo=fastapi)](services/api)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2016%20RLS-336791?style=for-the-badge&logo=postgresql)](infra/docker/compose.yml)
[![Neo4j](https://img.shields.io/badge/Graph-Neo4j%205.x-008CC1?style=for-the-badge&logo=neo4j)](services/api/app/services/neo4j_client.py)
[![Docker](https://img.shields.io/badge/Infra-Docker%20Compose-2496ED?style=for-the-badge&logo=docker)](infra/docker)

</div>

---

## 📑 Table of Contents

1. [Project Overview](#project-overview)
2. [System Architecture](#-system-architecture)
3. [Technology Stack](#-technology-stack)
4. [Repository Structure](#repository-structure)
5. [Prerequisites & Environment Setup](#-prerequisites--environment-setup)
6. [Quick Start — Full-Stack Docker Compose (Recommended)](#-quick-start--full-stack-docker-compose-recommended)
7. [Quick Start — Local Development (Without Containerized App)](#-quick-start--local-development-without-containerized-app)
8. [Real-World Data Ingestion (GLEIF + SEC EDGAR + OFAC)](#-real-world-data-ingestion-gleif--sec-edgar--ofac)
9. [2-Tier Multi-Tenant RBAC & Access Model](#-2-tier-multi-tenant-rbac--access-model)
10. [Security, Accounts, and Deployment Notes](#security-accounts-and-deployment-notes)
11. [Frontend Routes & UI Map](#-frontend-routes--ui-map)
12. [Backend API Routers & Endpoints](#-backend-api-routers--endpoints)
13. [Testing, Benchmarks & Verification](#-testing-benchmarks--verification)
14. [Troubleshooting & Operations](#-troubleshooting--operations)

---

## Project Overview

UBO Registry is a software platform for Know Your Business (KYB) and UBO workflows. It provides tenant-scoped workspaces for compliance teams and platform-level administration for Super Admins. The repository contains the web client, API, database migrations, test suites, and local Docker Compose infrastructure.

### Main workflows

- Create and review legal-entity records for KYB.
- Build and inspect multi-hop ownership graphs.
- Calculate direct and indirect ownership interests, including circular holdings.
- Screen entities and beneficial owners against the included sanctions reference data.
- Create enhanced due diligence cases with maker-checker approval.
- Manage tenant members, policy thresholds, API keys, and monitoring subscriptions.
- Record audit events and export PDF or JSON compliance dossiers.
- Manage tenants and platform integrations through the Super Admin workspace.

The application integrates with external registry sources where configured. Results and capabilities depend on the selected connectors, their configuration, and the availability and terms of those external services.

---

## 🏗️ System Architecture

```mermaid
flowchart LR
    User["Browser / Client\n(Next.js 15 :3000)"] -->|REST + JWT Bearer| API["FastAPI API\n(Python 3.13 :8000)"]
    API -->|RLS Tenant Context| PG[("PostgreSQL 16\nEntities, Cases, Audit, RBAC")]
    API -->|Cypher Multi-Hop| Neo4j[("Neo4j 5.x\nOwnership Graph")]
    API -->|Cache / Rate Limit| Redis[("Redis 7")]
    API -->|Documents / Dossiers| S3[("SeaweedFS S3\nEU / US / UK Buckets")]
    API -->|Publish delta.alerts| Kafka["Redpanda\n(Kafka-compatible)"]
    Kafka -->|Consume| Worker["delta_consumer.py\nWebhook Dispatcher"]
    API -->|Keyless Registry Sync| External["GLEIF API / SEC EDGAR / OFAC SDN"]
```

---

## 🧰 Technology Stack

| Layer | Technology | Purpose |
| :--- | :--- | :--- |
| **Frontend** | Next.js 15 (App Router), React, TypeScript, Tailwind CSS v4, `lucide-react`, `next-themes` | Multi-role UI, dark/light theme, responsive sidebar, auth context |
| **Graph UI** | Cytoscape.js | Interactive UBO & corporate ownership DAG explorer |
| **Backend API** | FastAPI, Uvicorn, Pydantic v2, SQLAlchemy (Async), Alembic | Async REST API, OpenAPI schema, security headers, RBAC |
| **Math & PDF** | NumPy, PyMuPDF (`fitz`) | Ownership calculations and PDF dossier generation |
| **Security** | JWT (HS256), bcrypt/passlib, PyOTP (MFA), `cryptography` (AES-256-GCM) | Authentication, MFA, encrypted PII/secrets, and signed webhook deliveries |
| **Relational DB** | PostgreSQL 16 | Primary store with Row-Level Security (RLS) & trigram matching |
| **Graph DB** | Neo4j 5.x | Multi-hop ownership graph traversal & cycle detection |
| **Streaming & Cache** | Redpanda (Kafka), Redis 7 | Event-driven delta monitoring & caching |
| **Object Storage** | SeaweedFS (S3-compatible) | Data-residency partitioned storage (`EU`, `US`, `UK` buckets) |
| **Testing & CI** | Pytest, TypeScript, Next.js build, GitHub Actions | Targeted API security test and frontend type/build checks; additional API tests are run separately |

---

## Repository Structure

The tree below highlights the main runtime, test, and deployment files. Generated dependencies and local secrets are intentionally excluded: `node_modules/`, Python virtual environments, build output, and `.env` are not part of the repository. `.env.example` contains placeholders only.

```text
UBO/
├── .env.example                                  # Environment variable template
├── .gitignore                                    # Local secrets, dependencies, and generated artifacts
├── .github/
│   └── workflows/ci.yml                          # GitHub Actions checks
├── package.json                                  # npm workspace scripts
├── package-lock.json                             # Locked JavaScript dependencies
├── README.md                                     # Project documentation
│
├── apps/
│   └── web/                                      # Next.js 15 Frontend (:3000)
│       ├── Dockerfile                            # Production container build
│       ├── next.config.ts
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── app/                              # App Router pages (see Routes table)
│           │   ├── page.tsx                      # / — Command Center
│           │   ├── login/page.tsx                # /login — Sign In
│           │   ├── admin/                        # Tenant workspace and team management
│           │   ├── super-admin/                  # Platform administration and team management
│           │   ├── entities/                     # /entities, /entities/new, /entities/[id], /entities/[id]/graph
│           │   ├── cases/                        # /cases, /cases/[id]
│           │   ├── dossiers/page.tsx             # /dossiers — PDF & JSON Dossiers
│           │   ├── monitoring/page.tsx           # /monitoring — Delta Webhooks
│           │   ├── audit/page.tsx                # /audit — SHA-256 Audit Trail
│           │   ├── settings/profile/page.tsx     # /settings/profile — My Account & Password
│           │   ├── auth/                         # /auth/sso, /auth/mfa, /auth/reset, /auth/invite
│           │   ├── legal/                        # /legal/privacy, /legal/terms
│           │   ├── welcome/page.tsx              # /welcome
│           │   ├── onboarding/page.tsx           # /onboarding
│           │   └── forbidden/page.tsx            # /forbidden
│           ├── components/
│           │   ├── AppShell.tsx                  # Role-scoped sidebar, mobile drawer, account menu
│           │   ├── SignOutConfirmModal.tsx       # Yes/No Sign-Out confirmation dialog
│           │   └── ...
│           ├── context/
│           │   └── AuthContext.tsx               # Session state & role-based post-login redirect
│           └── lib/
│               └── api.ts                        # Typed API client for FastAPI backend
│
├── services/
│   └── api/                                      # FastAPI Backend (:8000)
│       ├── Dockerfile
│       ├── alembic.ini
│       ├── pyproject.toml
│       ├── requirements.txt
│       ├── app/
│       │   ├── main.py                           # FastAPI entrypoint, CORS, security headers
│       │   ├── auth/
│       │   │   ├── rbac.py                       # 20-permission RBAC matrix & 4-Eyes enforcement
│       │   │   └── security.py                   # JWT creation/decoding & password hashing
│       │   ├── connectors/
│       │   │   └── gleif.py                      # Keyless GLEIF LEI & parent-child connector
│       │   ├── core/
│       │   │   ├── config.py                     # Settings loader from .env
│       │   │   └── crypto.py                     # AES-256-GCM PII & secret encryption
│       │   ├── data/
│       │   │   └── ofac_sdn_cache.json           # Local OFAC SDN sanctions dataset cache
│       │   ├── db/
│       │   │   ├── models.py                     # SQLAlchemy ORM models
│       │   │   └── session.py                    # Async engine, RLS tenant & super-admin sessions
│       │   ├── routers/
│       │   │   ├── health.py                     # /health (PostgreSQL connectivity)
│       │   │   ├── auth.py                       # /v1/auth/* (login, refresh, me, password)
│       │   │   ├── entities.py                   # /v1/entities/* (intake, list, detail, search)
│       │   │   ├── graph.py                      # /v1/graph/* (ownership DAG & Leontief UBOs)
│       │   │   ├── compliance.py                 # /v1/cases/*, /v1/screening/*, /v1/audit/*
│       │   │   ├── monitoring.py                 # /v1/monitoring/* (webhooks & delta alerts)
│       │   │   ├── dossier.py                    # /v1/dossiers/* (PDF & JSON exports)
│       │   │   ├── tenant_admin.py               # /v1/admin/* (team, policies, API keys)
│       │   │   └── super_admin.py                # /v1/super-admin/* (tenants, presets, DLQ)
│       │   ├── services/
│       │   │   ├── ubo_solver.py                 # Leontief (I - W)^(-1) * D ownership solver
│       │   │   ├── neo4j_client.py               # Neo4j Cypher graph queries
│       │   │   ├── screening_service.py          # OFAC 50% rule & fuzzy matching
│       │   │   ├── dossier_service.py            # PyMuPDF PDF & JSON dossier builder
│       │   │   ├── audit_service.py              # SHA-256 hash-chained audit writer/verifier
│       │   │   ├── monitoring_service.py         # Webhook registration & HMAC dispatch
│       │   │   ├── real_data_ingestor.py         # GLEIF + SEC EDGAR + OFAC ingestion engine
│       │   │   ├── extractor.py                  # PDF share-register extraction
│       │   │   ├── normalization.py              # Entity name/jurisdiction normalization
│       │   │   ├── recommender.py                # R1-R5 hybrid compliance recommendations
│       │   │   ├── kafka_producer.py             # Redpanda delta.alerts producer
│       │   │   └── storage.py                    # SeaweedFS S3 client
│       │   └── workers/
│       │       └── delta_consumer.py             # Background Kafka delta.alerts consumer
│       ├── db/
│       │   ├── migrations/                       # Alembic schema & RLS migrations
│       │   ├── seed.py                           # Bootstraps configured tenant administrators
│       │   └── ingest_real_data.py               # CLI script to ingest real corporate groups
│       └── tests/
│           ├── conftest.py
│           ├── benchmark_p95.py                  # <800ms p95 latency benchmark
│           ├── test_seed_bootstrap.py            # Bootstrap role/scope regression tests
│           ├── test_phase1_rls_auth.py
│           ├── test_phase2_ingestion.py
│           ├── test_phase3_graph_solver.py
│           ├── test_phase4_compliance.py
│           ├── test_phase5_admin_dossier.py
│           ├── test_phase8_security.py
│           └── test_delta_consumer.py
│
└── infra/
    └── docker/
        ├── compose.yml                           # Core infra: Postgres, Neo4j, Redis, Redpanda, SeaweedFS
        ├── compose.prod.yml                      # App services: api, web, delta-consumer worker
        └── postgres/                             # Postgres init scripts
```

`services/api/app/` contains the API routers, authorization and cryptography helpers, connectors, business services, and background worker. `apps/web/src/` contains the Next.js routes, shared components, authentication context, and typed API client. Database schema changes are versioned under `services/api/db/migrations/`.

---

## ⚙️ Prerequisites & Environment Setup

### Prerequisites
- **Docker Desktop** (with Docker Compose v2)
- **Node.js 20+** & `npm` (for local frontend development/typechecking)
- **Python 3.13+** (for local backend development & pytest)
- **Git**

### Environment Variables (`.env`)
Copy `.env.example` to `.env` in the repository root before starting:

```powershell
Copy-Item .env.example .env
```

Key variables defined in `.env.example`:

| Category | Variables | Notes |
| :--- | :--- | :--- |
| **PostgreSQL** | `DATABASE_URL`, `DATABASE_ADMIN_URL` | Asyncpg connection strings (app RLS vs admin migrations) |
| **Neo4j** | `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD` | Bolt connection to Neo4j 5.x |
| **Streaming & Cache** | `KAFKA_BOOTSTRAP_SERVERS`, `KAFKA_SECURITY_PROTOCOL`, `KAFKA_SASL_MECHANISM`, `KAFKA_SASL_USERNAME`, `KAFKA_SASL_PASSWORD`, `REDIS_URL` | Kafka/Redpanda transport and optional SASL authentication, plus Redis |
| **Object Storage** | `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_EU`, `S3_BUCKET_US`, `S3_BUCKET_UK` | S3-compatible buckets by data residency |
| **Auth & Crypto** | `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `PII_ENCRYPTION_KEY_B64` | JWT signing + base64 32-byte AES-256-GCM key |
| **Data Connectors** | `GLEIF_API_BASE`, `GLEIF_ALLOW_LIVE` | GLEIF live lookup is optional; deterministic fallback is available |
| **LLM (Optional)** | `LLM_PROVIDER`, `GEMINI_API_KEY`, `OPENAI_API_KEY` | Optional AI extraction enrichment |
| **Frontend** | `NEXT_PUBLIC_API_URL` | Public API URL embedded at build time (default: `http://localhost:8000`; not a secret) |

---

### Hosted Kafka, OCR, and MFA

- For a managed Kafka/Redpanda broker, set its bootstrap address and matching security protocol on the API service. Prefer `SASL_SSL` when the provider supplies SASL credentials; set the matching mechanism and credentials as private Render environment variables. Do not put credentials in the repository or `NEXT_PUBLIC_*` variables. If Kafka is not provisioned, document uploads remain available, but event publishing reports `false`.
- The API Docker image installs Tesseract English OCR data. Rebuild and redeploy the API image after changing the OCR runtime.
- Users can enroll in TOTP MFA from **My Account** after signing in. The authenticator secret is encrypted at rest; users must save it in their authenticator and confirm a current code before MFA is enabled.

---

## 🚀 Quick Start — Full-Stack Docker Compose (Recommended)

Run the entire stack (PostgreSQL, Neo4j, Redis, Redpanda, SeaweedFS, FastAPI API, Next.js Web, and Delta Consumer Worker) with one command:

### 1. Configure private credentials

```powershell
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
python -c "import base64, secrets; print(base64.b64encode(secrets.token_bytes(32)).decode())"
```

Generate unique values for the database, Neo4j, S3, and JWT credentials. Set `BOOTSTRAP_SUPER_ADMIN_EMAIL` and a private `BOOTSTRAP_SUPER_ADMIN_PASSWORD` for a fresh database. Set the Tenant Admin email and password only if you intend to create that account during bootstrap; otherwise leave its password empty. Generate a separate base64-encoded 32-byte value for `PII_ENCRYPTION_KEY_B64`. Update the database URLs to use the matching database passwords. `SEED_DEFAULT_PASSWORD` is only for test fixtures.

The root `.env` file is local configuration and must never be committed. `.env.example` is a safe template containing placeholders. `NEXT_PUBLIC_API_URL` is intentionally public and is included in the frontend bundle; never put credentials or API keys in any `NEXT_PUBLIC_*` variable.

The database and infrastructure ports bind to localhost. With an existing PostgreSQL volume, changing `.env` does not rotate the passwords stored in PostgreSQL; update both database role passwords before restarting the app. Existing encrypted PII and webhook secrets must be re-encrypted with a new key before replacing `PII_ENCRYPTION_KEY_B64`.

### 2. Build & Start All Services
```powershell
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml up --build -d
```

### 3. Run Database Migrations & Bootstrap Configured Accounts
```powershell
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api alembic upgrade head
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api python -m db.seed
```

The bootstrap script creates only the configured tenant, Super Admin, and (when its password is configured) Tenant Admin. It does not insert demo entities or extra test users.
Existing accounts are retained only when their role and tenant scope already match; bootstrap will not promote, move, or reactivate an existing account. A fresh database requires the Super Admin password to be supplied through a private deployment secret.

### 4. (Optional) Ingest External Registry & Sanctions Data
```powershell
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api python -m db.ingest_real_data
```

This command fetches from public GLEIF, SEC EDGAR, and OFAC sources and writes records to the configured databases. Review its scope and external data terms before running it outside a development environment.

### 5. Access the Platform
- **Web Application:** [http://localhost:3000/login](http://localhost:3000/login)
- **FastAPI Swagger Docs:** [http://localhost:8000/docs](http://localhost:8000/docs)
- **API Health Check:** [http://localhost:8000/health](http://localhost:8000/health)

### Useful Docker Lifecycle Commands
```powershell
# Check running containers & health
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml ps

# Rebuild only the web frontend after UI edits
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml up -d --build --no-deps web

# Rebuild only the FastAPI backend after API edits
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml up -d --build --no-deps api

# Tail logs
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml logs -f api web

# Stop all containers (preserves volumes)
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml down
```

---

## 💻 Quick Start — Local Development (Without Containerized App)

If you prefer running FastAPI and Next.js directly on your host machine while keeping databases in Docker:

### 1. Start Infrastructure Services Only
```powershell
docker compose --env-file .env -f infra/docker/compose.yml up -d
```

### 2. Setup & Run FastAPI Backend (`services/api`)
```powershell
cd services/api
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
alembic upgrade head
python -m db.seed
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Setup & Run Next.js Frontend (`apps/web`)
Open a second terminal:
```powershell
# Run from the repository root
npm ci
npm run dev:web
```

The frontend defaults to `http://localhost:8000` for its API. If you need a different API URL for local development, set `NEXT_PUBLIC_API_URL` in `apps/web/.env.local`. Open [http://localhost:3000/login](http://localhost:3000/login).

---

## 🌍 Real-World Data Ingestion (GLEIF + SEC EDGAR + OFAC)

The optional ingestion pipeline is implemented in [`services/api/app/services/real_data_ingestor.py`](services/api/app/services/real_data_ingestor.py) and [`services/api/db/ingest_real_data.py`](services/api/db/ingest_real_data.py). It uses public endpoints where available:

- **GLEIF API:** Fetches verified Legal Entity Identifiers (LEIs), registered addresses, jurisdictions, and parent/subsidiary ownership relationships.
- **SEC EDGAR:** Retrieves public corporate filing metadata from the SEC submissions API.
- **OFAC SDN Cache:** Screens against real sanctioned entities stored in [`services/api/app/data/ofac_sdn_cache.json`](services/api/app/data/ofac_sdn_cache.json).

Run ingestion manually after reviewing the target tenant and data scope:
```powershell
# Inside Docker
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api python -m db.ingest_real_data

# Or locally from services/api
.\.venv\Scripts\python.exe -m db.ingest_real_data
```

---

## 🔐 2-Tier Multi-Tenant RBAC & Access Model

The platform separates **Tier 1 Platform Administration** (`tenant_id = null`) from **Tier 2 Tenant Operations** (`tenant_id != null`):

### Role Hierarchy & Navigation Scope

| Role | Scope | Post-Login Landing | Sidebar Tabs Visible |
| :--- | :--- | :--- | :--- |
| **`SUPER_ADMIN`** | *Platform-level (`tenant_id = null`)* | `/super-admin` | `Super Admin` |
| **`TENANT_ADMIN`** | Tenant Organization | `/admin` | 7 Tenant Workspace Tabs + `Admin` |
| **`MLRO`** | Tenant Organization | `/` | 7 Tenant Workspace Tabs |
| **`ANALYST`** | Tenant Organization | `/` | 7 Tenant Workspace Tabs |
| **`AUDITOR`** | Tenant Organization | `/` | 7 Tenant Workspace Tabs |
| **`VIEWER`** | Tenant Organization | `/` | Read-only entity and case access |
| **`API_KEY`** | Service identity | N/A | Permission-limited API access; no user interface |

> Provisioning and initial tenant/admin setup are managed via `services/api/db/seed.py` locally or through the Tier 1 `/super-admin` and Tier 2 `/admin` panels.

### Why `SUPER_ADMIN` Cannot Open Tenant Tabs (`UBO-1004`)
By design, **Platform Super Admin** (`SUPER_ADMIN`) has `tenant_id = null` and manages **tenants, regulatory presets, connectors, and DLQs** on `/super-admin`. All tenant operational endpoints enforce strict multi-tenant isolation (`403 UBO-1004: Tenant context required`) so platform operators cannot cross into private tenant compliance data. To use Entity Registry, EDD Cases, Dossiers, Monitoring, or Audit Trail, sign in with a tenant-scoped account.

### 4-Eyes Compliance Workflow
1. **`ANALYST`** ingests an entity (`/entities/new`) and proposes an EDD case decision (`/cases`).
2. **`MLRO`** reviews and approves/rejects the case (`/cases/[id]`). Self-approval by the Maker is blocked (`403 UBO-1003`).
3. **`TENANT_ADMIN`** manages team members, threshold rules, API keys (`/admin`), and delta webhook subscriptions (`/monitoring`).
4. **`AUDITOR`** inspects and exports the immutable SHA-256 hash-chained audit trail (`/audit`) and compliance dossiers (`/dossiers`).

---

## Security, Accounts, and Deployment Notes

### Authentication and authorization

- API requests use signed JWT access tokens and validate the associated active user session.
- Passwords are stored as bcrypt hashes. TOTP-based MFA is supported.
- Backend permission checks enforce role access; tenant-scoped database operations use PostgreSQL row-level security.
- The Super Admin is platform-scoped (`tenant_id = null`); tenant members operate within their assigned tenant. The UI does not replace server-side authorization.
- The configured bootstrap script refuses to promote, move, or reactivate existing accounts. Existing accounts must already have the expected role and tenant scope.

These are application security controls, not a guarantee that every deployment is secure. Review the code, infrastructure, and operational controls for your hosting environment before going live.

### GitHub and secret handling

- Commit `.env.example` only as a template. Keep `.env`, production credentials, private keys, tokens, customer records, database dumps, and logs out of Git.
- The repository `.gitignore` excludes `.env`, local virtual environments, dependency folders, and generated artifacts. Verify the staged file list before every push.
- Do not put credentials in the README or in any `NEXT_PUBLIC_*` variable; Next.js embeds those values in browser-accessible output.
- Use a deployment secret manager or protected CI/CD secrets for passwords and encryption keys. Rotate any credential that is accidentally published.

### Before deploying outside localhost

The Compose files provide a local/self-hosted starting point; they are not a complete managed production deployment. Before exposing the app publicly:

1. Supply unique production secrets outside the repository and set a Super Admin password for a fresh database.
2. Set `CORS_ORIGINS` to a JSON array of exact trusted frontend origins, for example `["https://ubo-demo.vercel.app"]`. Wildcard origins are rejected.
3. Set `NEXT_PUBLIC_API_URL` to the browser-reachable HTTPS API URL at frontend build time. This value is public and must not contain credentials.
4. Put the web/API behind HTTPS. Keep PostgreSQL, Neo4j, Redis, Kafka, and object storage private.
5. Configure persistent backups, monitoring, log retention, and key-rotation procedures before handling real customer data.
6. Apply migrations, bootstrap only intended accounts, then verify health, authorization boundaries, and restore procedures in the target environment.

### Vercel frontend and Render API demo

The API Docker image listens on Render's `PORT` value and falls back to port `8000` for local use. Configure the Render health check to use `/health`.

For Vercel, import the repository as a Next.js project with `apps/web` as its root directory. Set the production environment variable `NEXT_PUBLIC_API_URL` to the Render API's HTTPS URL, then deploy. Because the frontend reads this variable at build time, redeploy after changing it. Add the deployed Vercel origin to `CORS_ORIGINS`; do not use a wildcard to permit preview deployments.

For Render, create a Docker web service using `services/api` as its root directory and `Dockerfile` as its Dockerfile. Configure the backend environment variables through Render's dashboard. At minimum, the service needs PostgreSQL connection URLs and matching passwords, `JWT_SECRET_KEY`, `PII_ENCRYPTION_KEY_B64`, Neo4j credentials, and S3-compatible storage credentials. Configure reachable Redis and Kafka endpoints when using features that depend on them; the localhost defaults in `.env.example` are only for local development.

The managed PostgreSQL provider must be provisioned with **separate** migration/admin and application credentials. The app password must belong to a non-privileged `ubo_app` role so tenant row-level security is effective. Both configured DB passwords must be at least 16 characters, and each URL password must match its corresponding password setting. The Docker-only script at [`infra/docker/postgres/01_init.sql`](infra/docker/postgres/01_init.sql) is not automatically run by Render. Confirm the managed database permits creating the required role and grants; if it does not, adapt and test the database setup before deployment. Do not point both URLs at an unrestricted database owner.

After provisioning database roles and configuring the Render service, run `alembic upgrade head` and then `python db/seed.py` once from the API service environment. Set the bootstrap Super Admin email/password and tenant name/slug for that initial run. Only set the Tenant Admin bootstrap credentials if that account should also be created. Remove bootstrap password values after successful initialization; do not run the optional real-data ingestor as a database initializer.

Use synthetic or explicitly approved data for a demo. A successful cloud build does not by itself verify data residency, database grants, backups, tenant isolation, or production readiness.

The `api` and `web` ports in `compose.prod.yml` are published on host interfaces by default; restrict network ingress or change the bindings for a local-only deployment.

---

## 🗺️ Frontend Routes & UI Map

| Route | Page | Description |
| :--- | :--- | :--- |
| `/` | Command Center | Executive KPI overview, risk distribution, and recent entities |
| `/entities` | Entity Registry | Searchable, filterable corporate registry with risk & shell badges |
| `/entities/new` | New Verification | KYB corporate intake, GLEIF LEI lookup, optional PDF share-register upload |
| `/entities/[id]` | Entity Profile | Ownership breakdown, UBO percentages, screening status, risk drivers |
| `/entities/[id]/graph` | Graph Explorer | Interactive Cytoscape.js multi-hop ownership & circular-holding DAG |
| `/cases` | EDD & Case Queue | 4-Eyes Maker-Checker verification queue & OFAC 50% rule screening |
| `/cases/[id]` | Case Workbench | Detailed investigation view with R1–R5 recommendations & sign-off |
| `/dossiers` | Dossiers & Reports | Generate and download regulator-ready PDF dossiers & JSON payloads |
| `/monitoring` | Delta Monitoring | Register AES-256-GCM encrypted webhooks & trigger/inspect delta alerts |
| `/audit` | Audit Trail | Immutable SHA-256 hash-chained ledger with live chain re-verification |
| `/admin` | Tenant Admin | Tier 2: Team RBAC management, UBO threshold studio, API keys |
| `/super-admin` | Super Admin | Tier 1: Provision tenants, quotas, data residency, regulatory presets |
| `/super-admin/team` | Super Admin Team | Platform-level team management |
| `/settings/profile` | Account & Security | View account details, rotate password, sign out (with Yes/No confirmation) |
| `/login` | Sign In | Email, password & optional TOTP authentication |
| `/auth/sso`, `/auth/mfa`, `/auth/reset`, `/auth/invite` | Auth Flows | SSO handshake, MFA challenge, password reset, team invite activation |
| `/welcome`, `/onboarding` | Onboarding | Welcome & organization onboarding pages |
| `/legal/privacy`, `/legal/terms` | Legal | Privacy policy & Terms of Service |
| `/forbidden` | 403 Access Denied | RBAC / 4-Eyes access restriction screen |

---

## 🔌 Backend API Routers & Endpoints

All API routers are mounted in [`services/api/app/main.py`](services/api/app/main.py) (interactive docs available at `http://localhost:8000/docs`):

| Router File | Base Prefix | Responsibilities |
| :--- | :--- | :--- |
| [`health.py`](services/api/app/routers/health.py) | `/health` | API liveness & PostgreSQL connectivity |
| [`auth.py`](services/api/app/routers/auth.py) | `/v1/auth` | JWT login, refresh, `/me`, password change, TOTP verification |
| [`entities.py`](services/api/app/routers/entities.py) | `/v1/entities` | Corporate KYB intake, trigram search, entity list & profile |
| [`graph.py`](services/api/app/routers/graph.py) | `/v1/graph` | Neo4j ownership graph & Leontief UBO resolution |
| [`compliance.py`](services/api/app/routers/compliance.py) | `/v1/cases`, `/v1/screening`, `/v1/audit` | EDD cases, 4-Eyes approval, OFAC screening, SHA-256 audit verification |
| [`monitoring.py`](services/api/app/routers/monitoring.py) | `/v1/monitoring` | Encrypted webhook subscriptions & delta alert simulation |
| [`dossier.py`](services/api/app/routers/dossier.py) | `/v1/dossiers` | PDF & JSON beneficial ownership dossier export |
| [`tenant_admin.py`](services/api/app/routers/tenant_admin.py) | `/v1/admin` | Tenant team management, threshold policies, API keys |
| [`super_admin.py`](services/api/app/routers/super_admin.py) | `/v1/super-admin` | Platform tenant provisioning, presets, connectors, DLQ |

---

## 🧪 Testing, Benchmarks & Verification

### 1. Backend tests

Run the bootstrap security regression tests:
```powershell
cd services/api
.\.venv\Scripts\python.exe -m pytest tests\test_seed_bootstrap.py -q
```

The broader API tests may require PostgreSQL and other services. Run integration tests only against a disposable test database, never a production database:
```powershell
cd services/api
.\.venv\Scripts\python.exe -m pytest -v
```

### 2. Latency & Concurrency Benchmark
```powershell
cd services/api
.\.venv\Scripts\python.exe tests/benchmark_p95.py
```

### 3. Frontend type check and production build
```powershell
# Run from the repository root
npm --workspace=apps/web run typecheck
npm run build:web
```

The GitHub Actions workflow runs the frontend type check/build and a targeted API security test. Check `.github/workflows/ci.yml` for the current CI scope; it is not a substitute for the full integration suite.

### 4. Verify Live Endpoints (PowerShell)
```powershell
Invoke-RestMethod http://localhost:8000/health
Invoke-WebRequest -Uri http://localhost:3000/login -UseBasicParsing | Select-Object StatusCode
```

---

## 🛠️ Troubleshooting & Operations

| Symptom | Cause | Resolution |
| :--- | :--- | :--- |
| **`UBO-1004: Tenant context required`** | Logged in as `SUPER_ADMIN` (`tenant_id = null`) and hitting a tenant-scoped API | Expected security isolation. Use `/super-admin` for platform management, or log in with a tenant-scoped account. |
| **`Role TENANT_ADMIN lacks permission ...`** | Action is reserved for another compliance role (e.g., `MLRO` for case approval, `ANALYST` for proposing/uploading docs) | Sign in with the appropriate 4-Eyes role (`MLRO` or `ANALYST`). |
| **PostgreSQL `psql` inside Docker** | Container uses `$POSTGRES_USER` and `$POSTGRES_DB` from `.env` | Run: `docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec -T postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"'` |
| **Frontend changes not showing on `:3000`** | Running containerized `ubo-web` image | Rebuild `web`: `docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml up -d --build --no-deps web` |
