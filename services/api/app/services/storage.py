import hashlib
import re
from pathlib import Path
from uuid import UUID

import boto3
from botocore.client import Config
from botocore.exceptions import ClientError

from app.core.config import settings

ALLOWED_MIME_TYPES = {
    "application/pdf",
    "image/png",
    "image/jpeg",
    "text/csv",
    "application/json",
    "text/plain",
}

_SAFE_FILENAME = re.compile(r"[^A-Za-z0-9._-]+")


def _bucket_for_region(residency_region: str | None) -> str:
    region = (residency_region or "EU").upper()
    if region == "US":
        return settings.S3_BUCKET_US
    if region == "UK":
        return settings.S3_BUCKET_UK
    return settings.S3_BUCKET_EU


def _get_s3_client():
    return boto3.client(
        "s3",
        endpoint_url=settings.S3_ENDPOINT,
        aws_access_key_id=settings.S3_ACCESS_KEY,
        aws_secret_access_key=settings.S3_SECRET_KEY,
        config=Config(signature_version="s3v4", s3={"addressing_style": "path"}),
        region_name="us-east-1",
    )


def sanitize_filename(filename: str) -> str:
    base = Path(filename or "document.bin").name
    cleaned = _SAFE_FILENAME.sub("_", base).strip("._")
    return cleaned or "document.bin"


def upload_entity_document(
    *,
    tenant_id: UUID,
    entity_id: UUID,
    filename: str,
    content_type: str,
    data: bytes,
    residency_region: str = "EU",
) -> tuple[str, str]:
    """Upload document bytes to SeaweedFS S3 under tenant-isolated key and return (s3_key, sha256)."""
    if content_type not in ALLOWED_MIME_TYPES:
        raise ValueError(f"Unsupported content_type: {content_type}")
    if len(data) == 0:
        raise ValueError("Empty file upload is not allowed")
    if len(data) > settings.MAX_UPLOAD_BYTES:
        raise ValueError(f"File exceeds MAX_UPLOAD_BYTES ({settings.MAX_UPLOAD_BYTES})")

    sha256 = hashlib.sha256(data).hexdigest()
    safe_name = sanitize_filename(filename)
    bucket = _bucket_for_region(residency_region)
    object_key = f"{tenant_id}/{entity_id}/{sha256[:16]}_{safe_name}"

    client = _get_s3_client()
    try:
        client.head_bucket(Bucket=bucket)
    except ClientError:
        try:
            client.create_bucket(Bucket=bucket)
        except ClientError:
            pass

    client.put_object(
        Bucket=bucket,
        Key=object_key,
        Body=data,
        ContentType=content_type,
        Metadata={"tenant_id": str(tenant_id), "entity_id": str(entity_id), "sha256": sha256},
    )
    return f"s3://{bucket}/{object_key}", sha256
