from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.session import ensure_user_approval_schema
from app.routers import auth, compliance, dossier, entities, graph, health, monitoring, onboarding, super_admin, tenant_admin


@asynccontextmanager
async def lifespan(_: FastAPI):
    await ensure_user_approval_schema()
    yield


app = FastAPI(
    title=f"{settings.PLATFORM_NAME} — Continuous Ultimate Beneficial Ownership Registry API",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    response.headers["Permissions-Policy"] = "geolocation=(), microphone=(), camera=()"
    if request.url.path.startswith("/v1/"):
        response.headers["Cache-Control"] = "no-store"
    return response

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(entities.router)
app.include_router(graph.router)
app.include_router(compliance.router)
app.include_router(monitoring.router)
app.include_router(super_admin.router)
app.include_router(tenant_admin.router)
app.include_router(dossier.router)
app.include_router(onboarding.router)
