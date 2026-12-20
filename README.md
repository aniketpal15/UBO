<div align="center">

# 🛡️ UBO — Continuous Ultimate Beneficial Ownership Registry & Corporate Verification Platform

**Enterprise Multi-Tenant RegTech Platform for Corporate KYB Intake, Multi-Hop Ownership Graph Traversal, Leontief Circular-Holding UBO Resolution, Sanctions Screening, 4-Eyes EDD Governance, and Regulator-Ready Audit Dossiers**

[![Next.js](https://img.shields.io/badge/Frontend-Next.js%2015%20%7C%20TypeScript-000000?style=for-the-badge&logo=nextdotjs)](apps/web)
[![FastAPI](https://img.shields.io/badge/Backend-FastAPI%20%7C%20Python%203.13-009688?style=for-the-badge&logo=fastapi)](services/api)
[![PostgreSQL](https://img.shields.io/badge/Database-PostgreSQL%2016%20RLS-336791?style=for-the-badge&logo=postgresql)](infra/docker/compose.yml)
[![Neo4j](https://img.shields.io/badge/Graph-Neo4j%205.x-008CC1?style=for-the-badge&logo=neo4j)](services/api/app/services/neo4j_client.py)
[![Docker](https://img.shields.io/badge/Infra-Docker%20Compose-2496ED?style=for-the-badge&logo=docker)](infra/docker)

</div>

---

## 📑 Table of Contents

1. [Executive Overview](#-executive-overview)
2. [System Architecture](#-system-architecture)
3. [Technology Stack](#-technology-stack)
4. [Complete Repository Structure](#-complete-repository-structure)
5. [Prerequisites & Environment Setup](#-prerequisites--environment-setup)
6. [Quick Start — Full-Stack Docker Compose (Recommended)](#-quick-start--full-stack-docker-compose-recommended)
7. [Quick Start — Local Development (Without Containerized App)](#-quick-start--local-development-without-containerized-app)
8. [Real-World Data Ingestion (GLEIF + SEC EDGAR + OFAC)](#-real-world-data-ingestion-gleif--sec-edgar--ofac)
9. [2-Tier Multi-Tenant RBAC & Access Model](#-2-tier-multi-tenant-rbac--access-model)
10. [Frontend Routes & UI Map](#-frontend-routes--ui-map)
11. [Backend API Routers & Endpoints](#-backend-api-routers--endpoints)
12. [Testing, Benchmarks & Verification](#-testing-benchmarks--verification)
13. [Troubleshooting & Operations](#-troubleshooting--operations)

---

## 🎯 Executive Overview

**UBO Registry** is a production-grade, multi-tenant **Know Your Business (KYB)** and **Ultimate Beneficial Ownership (UBO)** intelligence platform designed for financial institutions, compliance teams, MLROs, and platform operators.

### Key Capabilities
- **Multi-Tenant PostgreSQL Row-Level Security (RLS):** Strict tenant isolation (`tenant_id` scoping + `UBO-1004` enforcement) so organizations never see each other's entities, cases, webhooks, or audit logs.
- **Leontief Circular-Holding UBO Solver:** Resolves direct, indirect, and cyclic corporate ownership chains using NumPy matrix inversion $(I - W)^{-1} \cdot D$ in [`services/api/app/services/ubo_solver.py`](services/api/app/services/ubo_solver.py).
- **12 Shell-Company Heuristics & Risk Scoring:** Evaluates circular ownership, offshore/SPV layering, nominee directors, shared addresses, and rapid ownership mutations.
- **Interactive Ownership Graph Explorer:** Cytoscape.js DAG visualization (`apps/web/src/app/entities/[id]/graph/page.tsx`) backed by Neo4j 5.x multi-hop traversal.
- **Real-World Public Registry Ingestion:** 100% keyless ingestion from **GLEIF** (Legal Entity Identifiers & Level-2 parent-child relationships), **SEC EDGAR**, and **OFAC SDN** sanctions cache (`services/api/app/data/ofac_sdn_cache.json`).
- **Sanctions & 50% Rule Screening:** Automated entity & UBO screening against OFAC SDN lists with whitelist suppression support.
- **4-Eyes Maker-Checker EDD Governance:** Enforces separation of duties (`ANALYST` proposes → `MLRO` approves/rejects; self-approval blocked with HTTP `403 UBO-1003`).
- **Continuous Delta Monitoring:** AES-256-GCM encrypted webhook subscriptions, HMAC-SHA256 signed deliveries, Redpanda/Kafka `delta.alerts` stream, and background consumer worker (`services/api/app/workers/delta_consumer.py`).
- **Cryptographic SHA-256 Audit Ledger:** Append-only, hash-chained audit trail with live chain integrity verification.
- **Regulator-Ready Dossiers:** One-click PDF (PyMuPDF) and structured JSON beneficial ownership dossier exports with SHA-256 provenance.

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
| **Math & PDF** | NumPy, PyMuPDF (`fitz`) | Leontief circular-ownership solver & PDF dossier generation |
| **Security** | JWT (HS256), bcrypt/passlib, PyOTP (MFA), `cryptography` (AES-256-GCM) | Auth, 2FA TOTP, PII field encryption, HMAC webhook signing |
| **Relational DB** | PostgreSQL 16 | Primary store with Row-Level Security (RLS) & trigram matching |
| **Graph DB** | Neo4j 5.x | Multi-hop ownership graph traversal & cycle detection |
| **Streaming & Cache** | Redpanda (Kafka), Redis 7 | Event-driven delta monitoring & caching |
| **Object Storage** | SeaweedFS (S3-compatible) | Data-residency partitioned storage (`EU`, `US`, `UK` buckets) |
| **Testing & CI** | Pytest, `tsc`, Next.js build, GitHub Actions | Automated phase tests, latency p95 benchmark, CI pipeline |

---

## 📁 Complete Repository Structure

```text
UBO/
├── .env.example                                  # Environment variable template
├── .github/
│   └── workflows/ci.yml                          # GitHub Actions CI workflow
├── package.json                                  # Root workspace manifest
├── README.md                                     # Project documentation
├── UBO_PRD.pdf                                   # Product Requirements Document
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
│           │   ├── admin/page.tsx                # /admin — Tenant Admin Panel
│           │   ├── super-admin/page.tsx          # /super-admin — Platform Super Admin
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
│       │   │   ├── health.py                     # /health, /ready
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
│       │   ├── seed.py                           # Seeds Alpha Bank AG, Beta FinTech & 6 demo users
│       │   └── ingest_real_data.py               # CLI script to ingest real corporate groups
│       └── tests/
│           ├── conftest.py
│           ├── benchmark_p95.py                  # <800ms p95 latency benchmark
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
| **Streaming & Cache** | `KAFKA_BOOTSTRAP_SERVERS`, `REDIS_URL` | Redpanda broker & Redis cache |
| **Object Storage** | `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_BUCKET_EU`, `S3_BUCKET_US`, `S3_BUCKET_UK` | SeaweedFS S3 buckets by data residency |
| **Auth & Crypto** | `JWT_SECRET_KEY`, `JWT_ALGORITHM`, `ACCESS_TOKEN_EXPIRE_MINUTES`, `REFRESH_TOKEN_EXPIRE_DAYS`, `PII_ENCRYPTION_KEY_B64` | JWT signing + base64 32-byte AES-256-GCM key |
| **Data Connectors** | `GLEIF_API_BASE`, `UK_CH_API_KEY`, `SEC_EDGAR_USER_AGENT` | GLEIF & SEC EDGAR work 100% keyless |
| **LLM (Optional)** | `LLM_PROVIDER`, `GEMINI_API_KEY`, `OPENAI_API_KEY` | Optional AI extraction enrichment |
| **Frontend** | `NEXT_PUBLIC_API_BASE_URL` | Backend API URL (default: `http://localhost:8000`) |

---

## 🚀 Quick Start — Full-Stack Docker Compose (Recommended)

Run the entire stack (PostgreSQL, Neo4j, Redis, Redpanda, SeaweedFS, FastAPI API, Next.js Web, and Delta Consumer Worker) with one command:

### 1. Configure private credentials

```powershell
Copy-Item .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
python -c "import base64, secrets; print(base64.b64encode(secrets.token_bytes(32)).decode())"
```

Generate separate values for `POSTGRES_ADMIN_PASSWORD`, `POSTGRES_APP_PASSWORD`, `SEED_DEFAULT_PASSWORD`, `NEO4J_PASSWORD`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, and `JWT_SECRET_KEY`; generate a base64-encoded 32-byte value for `PII_ENCRYPTION_KEY_B64`. Replace every `replace_with_...` value in `.env`, including the matching passwords in `DATABASE_URL` and `DATABASE_ADMIN_URL`. `SEED_DEFAULT_PASSWORD` is used for every demo account; do not use demo seeding in production. Keep `.env` private and never commit it.

The database and infrastructure ports bind to localhost. With an existing PostgreSQL volume, changing `.env` does not rotate the passwords stored in PostgreSQL; update both database role passwords before restarting the app. Existing encrypted PII and webhook secrets must be re-encrypted with a new key before replacing `PII_ENCRYPTION_KEY_B64`.

### 2. Build & Start All Services
```powershell
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml up --build -d
```

### 3. Run Database Migrations & Seed Demo Tenants/Users
```powershell
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api alembic upgrade head
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api python db/seed.py
```

### 4. (Optional) Ingest Real-World Corporate Groups & Sanctions Data
```powershell
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api python db/ingest_real_data.py
```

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
python db/seed.py
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 3. Setup & Run Next.js Frontend (`apps/web`)
Open a second terminal:
```powershell
cd apps/web
npm install
npm run dev
```

Open [http://localhost:3000/login](http://localhost:3000/login).

---

## 🌍 Real-World Data Ingestion (GLEIF + SEC EDGAR + OFAC)

The platform ships with a **100% keyless** real-world data ingestion pipeline in [`services/api/app/services/real_data_ingestor.py`](services/api/app/services/real_data_ingestor.py) and [`services/api/db/ingest_real_data.py`](services/api/db/ingest_real_data.py):

- **GLEIF API:** Fetches verified Legal Entity Identifiers (LEIs), registered addresses, jurisdictions, and parent/subsidiary ownership relationships.
- **SEC EDGAR:** Pulls public corporate filing metadata (`SEC_EDGAR_USER_AGENT`).
- **OFAC SDN Cache:** Screens against real sanctioned entities stored in [`services/api/app/data/ofac_sdn_cache.json`](services/api/app/data/ofac_sdn_cache.json).

Run ingestion manually at any time:
```powershell
# Inside Docker
docker compose --env-file .env -f infra/docker/compose.yml -f infra/docker/compose.prod.yml exec api python db/ingest_real_data.py

# Or locally from services/api
.\.venv\Scripts\python.exe db/ingest_real_data.py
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

> Provisioning and initial tenant/admin setup are managed via `services/api/db/seed.py` locally or through the Tier 1 `/super-admin` and Tier 2 `/admin` panels.

### Why `SUPER_ADMIN` Cannot Open Tenant Tabs (`UBO-1004`)
By design, **Platform Super Admin** (`SUPER_ADMIN`) has `tenant_id = null` and manages **tenants, regulatory presets, connectors, and DLQs** on `/super-admin`. All tenant operational endpoints enforce strict multi-tenant isolation (`403 UBO-1004: Tenant context required`) so platform operators cannot cross into private tenant compliance data. To use Entity Registry, EDD Cases, Dossiers, Monitoring, or Audit Trail, sign in with a tenant-scoped account.

### 4-Eyes Compliance Workflow
1. **`ANALYST`** ingests an entity (`/entities/new`) and proposes an EDD case decision (`/cases`).
2. **`MLRO`** reviews and approves/rejects the case (`/cases/[id]`). Self-approval by the Maker is blocked (`403 UBO-1003`).
3. **`TENANT_ADMIN`** manages team members, threshold rules, API keys (`/admin`), and delta webhook subscriptions (`/monitoring`).
4. **`AUDITOR`** inspects and exports the immutable SHA-256 hash-chained audit trail (`/audit`) and compliance dossiers (`/dossiers`).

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
| [`health.py`](services/api/app/routers/health.py) | `/health`, `/ready` | Liveness & DB/Neo4j readiness probes |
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

### 1. Backend Pytest Suite (Phases 1–8 + Delta Consumer)
```powershell
cd services/api
.\.venv\Scripts\python.exe -m pytest -v
```

### 2. Latency & Concurrency Benchmark (<800ms p95 SLA)
```powershell
cd services/api
.\.venv\Scripts\python.exe tests/benchmark_p95.py
```

### 3. Frontend TypeScript Check & Production Build
```powershell
cd apps/web
npx tsc --noEmit && npx next build
```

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
