<div align="center">

# UBOTRAX

**Continuous beneficial-ownership intelligence for modern compliance teams.**

UBOTRAX helps organizations collect corporate information, understand complex ownership structures, review risk signals, manage due-diligence work, and maintain an auditable compliance record.

<p>
  <a href="https://ubotrax.cv">Visit UBOTRAX</a> ·
  <a href="https://github.com/aniketpal15/UBO">Source repository</a>
</p>

</div>

---

## What UBOTRAX Does

UBOTRAX is a multi-tenant compliance workspace built around beneficial-ownership verification. It brings several related activities into one workflow:

- **Corporate onboarding** — collect and review legal-entity information.
- **Ownership intelligence** — map direct and indirect ownership relationships.
- **Beneficial-owner resolution** — identify effective ownership and control across multiple layers.
- **Document processing** — extract information from corporate documents, including scanned PDFs where OCR is available.
- **Risk and screening review** — surface relevant risk indicators for compliance teams.
- **Case management** — coordinate enhanced due diligence and approval workflows.
- **Continuous monitoring** — track changes and organize follow-up work.
- **Audit-ready reporting** — produce structured records and compliance dossiers.

UBOTRAX is decision-support software. Compliance professionals remain responsible for reviewing evidence and making final regulatory determinations.

## How It Works

```mermaid
flowchart LR
    A[Organization onboarding] --> B[Entity and document review]
    B --> C[Ownership graph analysis]
    C --> D[Risk and screening review]
    D --> E[Case approval workflow]
    E --> F[Monitoring and audit reporting]
```

1. An organization is onboarded into its own workspace.
2. Authorized users submit entity details and supporting documents.
3. The platform normalizes ownership information and builds a relationship graph.
4. Beneficial ownership, control paths, and risk signals are presented for review.
5. Compliance users collaborate on cases using role-based approval controls.
6. Approved findings can be monitored and exported as auditable reports.

## Product Areas

| Area | Purpose |
| --- | --- |
| **Command Center** | Overview of tracked entities, risk posture, and current work. |
| **Entity Registry** | Search and review corporate entities and their verification status. |
| **Graph Explorer** | Visualize ownership relationships and control paths. |
| **EDD & Case Queue** | Manage enhanced due diligence and maker-checker review. |
| **Dossiers & Reports** | Generate structured PDF and JSON compliance outputs. |
| **Delta Monitoring** | Organize ownership-change alerts and follow-up actions. |
| **Audit Trail** | Review a tamper-evident history of important workspace actions. |
| **Administration** | Manage workspace members, policies, and platform configuration. |

## High-Level Architecture

UBOTRAX separates the browser experience, business API, relational records, graph analysis, and supporting services. This keeps responsibilities clear and allows each layer to be operated independently.

```text
Browser
  │
  ▼
Next.js web application
  │
  ▼
FastAPI application service
  ├── Relational data and access controls
  ├── Ownership graph calculations
  ├── Document extraction and report generation
  ├── Monitoring and background processing
  └── Optional external registry and screening connectors
```

### Technology stack

- **Web:** Next.js, React, TypeScript, Tailwind CSS, and responsive role-aware screens.
- **API:** FastAPI, Python, Pydantic, SQLAlchemy, and Alembic.
- **Relational data:** PostgreSQL with tenant-aware access controls.
- **Graph analysis:** Neo4j for multi-hop ownership relationships.
- **Documents:** PDF extraction/OCR and generated compliance dossiers.
- **Authentication:** Password authentication, session tokens, role checks, and optional TOTP MFA.
- **Operations:** Docker Compose for local services and independent deployment of the web and API applications.

## Repository Structure

The repository is organized by product responsibility:

```text
UBO/
├── apps/
│   └── web/                 # Next.js user interface and public pages
│       └── src/
│           ├── app/         # Pages and route-level screens
│           ├── components/  # Shared navigation, shells, and UI components
│           ├── context/     # Client session and authentication state
│           └── lib/         # Shared client helpers and branding
│
├── services/
│   └── api/                 # FastAPI business and integration service
│       ├── app/
│       │   ├── auth/        # Authentication and authorization helpers
│       │   ├── core/        # Configuration and security primitives
│       │   ├── db/          # Database models and session management
│       │   ├── routers/     # API request boundaries
│       │   └── services/    # Ownership, documents, screening, and reporting logic
│       ├── db/              # Migrations and controlled bootstrap utilities
│       └── tests/           # Backend and workflow tests
│
├── infra/
│   └── docker/              # Local development service definitions
├── .github/                 # Repository automation and CI configuration
├── .env.example             # Safe environment-variable template
├── package.json             # Workspace scripts
└── README.md                # This guide
```

Generated dependencies, local environments, build output, logs, and private `.env` files are intentionally not part of the project documentation or source workflow.

## Run Locally

### Prerequisites

- Node.js 20 or newer
- Python 3.13 or newer
- Docker Desktop with Docker Compose
- Git

### 1. Get the source and prepare configuration

```powershell
git clone https://github.com/aniketpal15/UBO.git
cd UBO
Copy-Item .env.example .env
```

Fill the local `.env` file with private development values appropriate for your machine. Never commit `.env`, passwords, tokens, encryption keys, database dumps, or customer data.

### 2. Start local services

The repository includes Docker Compose definitions for local development. Start only after reviewing the environment template:

```powershell
docker compose --env-file .env -f infra/docker/compose.yml up -d
```

The API and web applications can also be run directly from their respective folders during development. The available npm scripts and Python dependency files document the supported commands.

### 3. Start the web application

From the repository root:

```powershell
npm ci
npm run dev:web
```

The local web application is normally available at `http://localhost:3000`.

### 4. Validate changes

```powershell
npm --workspace=apps/web run typecheck
npm run build:web
```

Backend tests may require the local database and supporting services. Use a disposable development or test environment rather than a production database.

## Deployment Overview

UBOTRAX can be deployed as separate web and API services:

- Deploy the Next.js application from [`apps/web`](apps/web) on a frontend hosting provider.
- Deploy the FastAPI service from [`services/api`](services/api) using its Dockerfile.
- Configure private API, database, storage, authentication, and integration values through the hosting provider’s protected environment settings.
- Configure the frontend with the public HTTPS API address at build time.
- Allow only the intended frontend origins in the API’s CORS configuration.
- Rebuild the API image whenever OCR or other system-level dependencies change.

Do not place secrets in the repository, browser-visible environment variables, screenshots, issue reports, or README files.

## Security and Privacy Principles

- Tenant data is designed to remain isolated between organizations.
- Authorization is enforced by the API, not only by hidden or visible UI controls.
- Passwords and sensitive values are handled through dedicated security utilities.
- MFA secrets are encrypted before storage when MFA is enabled.
- Audit records are designed to be verifiable and tamper-evident.
- Production credentials should be managed by a secret manager or protected deployment settings.
- Use synthetic or explicitly approved data for demonstrations and testing.

This repository is a software project, not a compliance certification. Review the implementation, hosting configuration, access policies, backups, monitoring, and applicable regulations before using it with real customer data.

## Project Links

- **Live website:** [ubotrax.cv](https://ubotrax.cv)
- **GitHub repository:** [github.com/aniketpal15/UBO](https://github.com/aniketpal15/UBO)
- **Local web app:** `http://localhost:3000`
- **Local API:** `http://localhost:8000` when running the API locally

## Contributing Safely

1. Create a focused branch for your change.
2. Keep credentials and customer data out of commits.
3. Run the relevant frontend and backend checks locally.
4. Review the staged file list before pushing.
5. Describe behavior changes and validation results in the pull request.

If a secret is accidentally committed, rotate it immediately and remove it from the repository history using the appropriate GitHub process. Do not paste the secret into an issue or chat.

## License

No license is currently declared for this repository. Contact the project owner before redistributing or using the code outside the project’s intended context.
