from typing import Literal
from uuid import UUID, uuid4

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from app.auth.rbac import AuthContext, require_permission
from app.connectors.gleif import lookup_gleif
from app.core.config import settings
from app.db.models import Document, Entity, Tenant
from app.db.session import tenant_session
from app.services.extractor import (
    CapTableExtraction,
    OcrUnavailableError,
    extract_cap_table,
)
from app.services.kafka_producer import TOPIC_ENTITY_INGESTED, publish_event
from app.services.normalization import find_fuzzy_entity_matches, normalize_entity_name
from app.services.storage import upload_entity_document

router = APIRouter(prefix="/v1/entities", tags=["entities"])

ENTITY_TYPES = Literal[
    "CORP", "LLC", "PLC", "LP", "LLP", "TRUST", "FOUNDATION",
    "ANSTALT", "SPV_PCC", "CHARITY", "SOE", "LISTED", "FUND",
    "PARTNERSHIP", "SOLE_PROP", "SHELL_SUSP",
]


class EntityVerifyRequest(BaseModel):
    legal_name: str = Field(min_length=2, max_length=256)
    entity_type: ENTITY_TYPES = "LLC"
    jurisdiction_code: str = Field(min_length=2, max_length=2)
    reg_number: str | None = Field(default=None, max_length=64)
    lei_code: str | None = Field(default=None, min_length=20, max_length=20)
    risk_tier: Literal["LOW", "MEDIUM", "HIGH", "CRITICAL"] = "MEDIUM"


class EntityBatchVerifyRequest(BaseModel):
    entities: list[EntityVerifyRequest] = Field(min_length=1, max_length=100)


class FuzzyMatchOut(BaseModel):
    entity_id: UUID
    legal_name: str
    normalized_name: str
    jurisdiction_code: str
    lei_code: str | None
    similarity: float


class EntityOut(BaseModel):
    id: UUID
    tenant_id: UUID
    neo4j_node_id: str
    legal_name: str
    normalized_name: str
    entity_type: str
    jurisdiction_code: str
    reg_number: str | None
    lei_code: str | None
    risk_tier: str
    shell_score: int
    status: str


class EntityVerifyResponse(BaseModel):
    entity: EntityOut
    fuzzy_matches: list[FuzzyMatchOut]
    gleif_source: str | None = None
    kafka_published: bool = False


class DocumentUploadResponse(BaseModel):
    document_id: UUID
    entity_id: UUID
    s3_object_key: str
    sha256_checksum: str
    ocr_status: str
    extraction: CapTableExtraction
    kafka_published: bool = False


def _to_entity_out(ent: Entity) -> EntityOut:
    return EntityOut(
        id=ent.id,
        tenant_id=ent.tenant_id,
        neo4j_node_id=ent.neo4j_node_id,
        legal_name=ent.legal_name,
        normalized_name=ent.normalized_name,
        entity_type=ent.entity_type,
        jurisdiction_code=ent.jurisdiction_code,
        reg_number=ent.reg_number,
        lei_code=ent.lei_code,
        risk_tier=ent.risk_tier,
        shell_score=ent.shell_score,
        status=ent.status,
    )


async def _ingest_single_entity(auth: AuthContext, payload: EntityVerifyRequest) -> EntityVerifyResponse:
    if auth.tenant_id is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="UBO-1004: Tenant context required for entity ingestion",
        )

    jur = payload.jurisdiction_code.upper()
    norm_name = normalize_entity_name(payload.legal_name)
    gleif_rec = await lookup_gleif(
        lei=payload.lei_code,
        legal_name=payload.legal_name,
        jurisdiction_code=jur,
    )
    resolved_lei = (payload.lei_code.upper() if payload.lei_code else None) or (
        gleif_rec.lei if gleif_rec else None
    )

    async with tenant_session(auth.tenant_id) as session:
        matches = await find_fuzzy_entity_matches(session, payload.legal_name, threshold=0.35, limit=5)

        entity_id = uuid4()
        entity = Entity(
            id=entity_id,
            tenant_id=auth.tenant_id,
            neo4j_node_id=f"ent:{entity_id}",
            legal_name=payload.legal_name.strip(),
            normalized_name=norm_name,
            entity_type=payload.entity_type,
            jurisdiction_code=jur,
            reg_number=payload.reg_number,
            lei_code=resolved_lei,
            risk_tier=payload.risk_tier,
            shell_score=0,
            status="INGESTED",
        )
        session.add(entity)
        await session.flush()
        entity_out = _to_entity_out(entity)

    kafka_ok = await publish_event(
        TOPIC_ENTITY_INGESTED,
        key=str(entity.id),
        payload={
            "tenant_id": str(auth.tenant_id),
            "entity_id": str(entity.id),
            "legal_name": entity.legal_name,
            "normalized_name": entity.normalized_name,
            "jurisdiction_code": entity.jurisdiction_code,
            "lei_code": entity.lei_code,
            "actor_user_id": str(auth.user_id),
        },
    )

    return EntityVerifyResponse(
        entity=entity_out,
        fuzzy_matches=[
            FuzzyMatchOut(
                entity_id=m.entity_id,
                legal_name=m.legal_name,
                normalized_name=m.normalized_name,
                jurisdiction_code=m.jurisdiction_code,
                lei_code=m.lei_code,
                similarity=m.similarity,
            )
            for m in matches
        ],
        gleif_source=gleif_rec.source if gleif_rec else None,
        kafka_published=kafka_ok,
    )


@router.post("/verify", response_model=EntityVerifyResponse, status_code=status.HTTP_201_CREATED)
async def verify_entity(
    payload: EntityVerifyRequest,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    return await _ingest_single_entity(auth, payload)


@router.post("/verify/batch", status_code=status.HTTP_201_CREATED)
async def verify_entities_batch(
    payload: EntityBatchVerifyRequest,
    auth: AuthContext = Depends(require_permission("entities:verify")),
):
    results = [await _ingest_single_entity(auth, item) for item in payload.entities]
    return {"count": len(results), "items": results}


@router.get("", response_model=list[EntityOut])
async def list_entities(
    q: str | None = Query(default=None, min_length=2, max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    offset: int = Query(default=0, ge=0),
    auth: AuthContext = Depends(require_permission("entities:read")),
):
    async with tenant_session(auth.tenant_id) as session:
        if q:
            matches = await find_fuzzy_entity_matches(session, q, threshold=0.25, limit=limit)
            ids = [m.entity_id for m in matches]
            if not ids:
                return []
            res = await session.execute(select(Entity).where(Entity.id.in_(ids)))
            entities_by_id = {e.id: e for e in res.scalars().all()}
            return [_to_entity_out(entities_by_id[eid]) for eid in ids if eid in entities_by_id]

        res = await session.execute(
            select(Entity).order_by(Entity.updated_at.desc()).limit(limit).offset(offset)
        )
        return [_to_entity_out(e) for e in res.scalars().all()]


@router.get("/{entity_id}", response_model=EntityOut)
async def get_entity(
    entity_id: UUID,
    auth: AuthContext = Depends(require_permission("entities:read")),
):
    async with tenant_session(auth.tenant_id) as session:
        res = await session.execute(select(Entity).where(Entity.id == entity_id))
        entity = res.scalar_one_or_none()
        if not entity:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")
        return _to_entity_out(entity)


@router.post("/{entity_id}/documents", response_model=DocumentUploadResponse, status_code=status.HTTP_201_CREATED)
async def upload_document(
    entity_id: UUID,
    doc_type: str = Form(default="CAP_TABLE"),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(require_permission("docs:upload")),
):
    if auth.tenant_id is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="UBO-1004: Tenant context required")

    data = await file.read(settings.MAX_UPLOAD_BYTES + 1)
    if not data:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="UBO-2002: Empty file upload")
    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"UBO-2002: File exceeds MAX_UPLOAD_BYTES ({settings.MAX_UPLOAD_BYTES})",
        )
    content_type = file.content_type or "application/octet-stream"

    async with tenant_session(auth.tenant_id) as session:
        ent_res = await session.execute(select(Entity).where(Entity.id == entity_id))
        entity = ent_res.scalar_one_or_none()
        if not entity:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="UBO-2001: Entity not found")

        tenant_res = await session.execute(select(Tenant).where(Tenant.id == auth.tenant_id))
        tenant = tenant_res.scalar_one_or_none()
        residency = tenant.residency_region if tenant else "EU"

        try:
            extraction = extract_cap_table(
                data=data,
                content_type=content_type,
                doc_type=doc_type,
                entity_name=entity.legal_name,
            )
        except OcrUnavailableError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="UBO-2003: OCR is unavailable for this scanned PDF",
            ) from exc
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"UBO-2002: {exc}",
            ) from exc

        try:
            s3_key, sha256 = upload_entity_document(
                tenant_id=auth.tenant_id,
                entity_id=entity.id,
                filename=file.filename or "cap_table.pdf",
                content_type=content_type,
                data=data,
                residency_region=residency,
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"UBO-2002: {exc}") from exc

        if extraction.holders:
            ocr_status = "EXTRACTED"
        elif extraction.extractor_engine == "pymupdf_ocr":
            ocr_status = "OCR_COMPLETE"
        elif extraction.raw_char_count:
            ocr_status = "TEXT_EXTRACTED_NO_HOLDERS"
        else:
            ocr_status = "NO_TEXT_EXTRACTED"

        doc = Document(
            id=uuid4(),
            tenant_id=auth.tenant_id,
            entity_id=entity.id,
            doc_type=doc_type,
            s3_object_key=s3_key,
            sha256_checksum=sha256,
            ocr_status=ocr_status,
            extracted_json=extraction.model_dump(),
            min_confidence=extraction.min_confidence,
        )
        session.add(doc)
        await session.flush()
        doc_id = doc.id

    kafka_ok = await publish_event(
        TOPIC_ENTITY_INGESTED,
        key=str(entity.id),
        payload={
            "tenant_id": str(auth.tenant_id),
            "entity_id": str(entity.id),
            "document_id": str(doc_id),
            "s3_object_key": s3_key,
            "holders_extracted": len(extraction.holders),
        },
    )

    return DocumentUploadResponse(
        document_id=doc_id,
        entity_id=entity.id,
        s3_object_key=s3_key,
        sha256_checksum=sha256,
        ocr_status=ocr_status,
        extraction=extraction,
        kafka_published=kafka_ok,
    )
