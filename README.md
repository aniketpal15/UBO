# UBO — Continuous Ultimate Beneficial Ownership Registry & Corporate Verification Platform

Enterprise multi-tenant RegTech platform for corporate KYB intake, multi-hop Neo4j ownership graph traversal, Leontief circular-holding UBO resolution `(I - W)^(-1) * D`, 12 shell-company heuristics, sanctions/PEP screening, 4-eyes Maker-Checker EDD case governance, SHA-256 hash-chained audit logging, and regulator-ready PDF/JSON dossier generation.

## Architecture
- **Frontend**: `apps/web` — Next.js 15 (TypeScript), Tailwind CSS v4, Cytoscape.js interactive DAG explorer
- **Backend API**: `services/api` — FastAPI (Python 3.13), SQLAlchemy Async + Alembic, NumPy Leontief UBO solver, PyMuPDF PDF dossier generator, AES-256-GCM PII encryption
- **Data & Streaming**: PostgreSQL 16 (Row-Level Security), Neo4j 5.x, Redis 7, Redpanda (Kafka-compatible), SeaweedFS (S3-compatible)

## Quick Start (Local Development)
1. **Start Infrastructure** (Docker Desktop running):
   ```powershell
   docker compose -f infra/docker/compose.yml up -d
   ```
2. **Migrate & Run FastAPI Backend**:
   ```powershell
   cd services/api
   .\.venv\Scripts\alembic.exe upgrade head
   .\.venv\Scripts\uvicorn.exe app.main:app --host 127.0.0.1 --port 8000
   ```
3. **Run Next.js Frontend**:
   ```powershell
   cd apps/web
   npm run dev
   ```
   Open [http://localhost:3000/login](http://localhost:3000/login) (seeded demo login: `admin@alpha.local` / `UboDevPass!2026`).

## Verification & Benchmarks
- **Full Backend Pytest Suite (Phases 1–8)**:
  ```powershell
  cd services/api
  .\.venv\Scripts\python.exe -m pytest -v
  ```
- **Latency & Concurrency Benchmark (<800ms p95 SLA)**:
  ```powershell
  cd services/api
  .\.venv\Scripts\python.exe tests/benchmark_p95.py
  ```
- **Frontend Typecheck & Production Build**:
  ```powershell
  cd apps/web
  npx tsc --noEmit && npx next build
  ```

## Full-Stack Docker Compose
```powershell
docker compose -f infra/docker/compose.yml -f infra/docker/compose.prod.yml up --build -d
```
