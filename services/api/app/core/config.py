import base64
import binascii
from pathlib import Path
from typing import Literal
from urllib.parse import unquote, urlsplit

from pydantic import Field, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_parents = Path(__file__).resolve().parents
ROOT_DIR = _parents[4] if len(_parents) > 4 else _parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str
    DATABASE_ADMIN_URL: str
    POSTGRES_ADMIN_PASSWORD: str = Field(min_length=16)
    POSTGRES_APP_PASSWORD: str = Field(min_length=16)
    CORS_ORIGINS: list[str] = Field(default_factory=lambda: ["http://localhost:3000"])
    SEED_DEFAULT_PASSWORD: str = ""
    BOOTSTRAP_SUPER_ADMIN_EMAIL: str = ""
    BOOTSTRAP_SUPER_ADMIN_PASSWORD: str = ""
    BOOTSTRAP_TENANT_ADMIN_EMAIL: str = ""
    BOOTSTRAP_TENANT_ADMIN_PASSWORD: str = ""
    BOOTSTRAP_TENANT_NAME: str = "UBOTRAX"
    BOOTSTRAP_TENANT_SLUG: str = ""
    PLATFORM_NAME: str = "UBOTRAX"
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_PASSWORD: str = Field(min_length=16)
    REDIS_URL: str = "redis://localhost:6379/0"
    KAFKA_BOOTSTRAP_SERVERS: str = "localhost:19092"
    KAFKA_SECURITY_PROTOCOL: Literal[
        "PLAINTEXT", "SSL", "SASL_PLAINTEXT", "SASL_SSL"
    ] = "PLAINTEXT"
    KAFKA_SASL_MECHANISM: str = ""
    KAFKA_SASL_USERNAME: str = ""
    KAFKA_SASL_PASSWORD: str = ""
    JWT_SECRET_KEY: str = Field(min_length=32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PII_ENCRYPTION_KEY_B64: str

    S3_ENDPOINT: str = "http://localhost:19000"
    S3_ACCESS_KEY: str = Field(min_length=8)
    S3_SECRET_KEY: str = Field(min_length=16)
    S3_BUCKET_EU: str = "ubo-docs-eu"
    S3_BUCKET_US: str = "ubo-docs-us"
    S3_BUCKET_UK: str = "ubo-docs-uk"

    GLEIF_API_BASE: str = "https://api.gleif.org/api/v1"
    GLEIF_ALLOW_LIVE: bool = False
    LLM_PROVIDER: str = "mock"
    GEMINI_API_KEY: str = ""
    OPENAI_API_KEY: str = ""
    MAX_UPLOAD_BYTES: int = 25 * 1024 * 1024

    @field_validator("JWT_SECRET_KEY")
    @classmethod
    def require_private_jwt_secret(cls, value: str) -> str:
        if value == "dev_ubo_jwt_secret_change_in_prod_32bytes_min" or value.startswith(
            "replace_"
        ):
            raise ValueError("JWT_SECRET_KEY must be replaced with a private random secret")
        return value

    @field_validator("PII_ENCRYPTION_KEY_B64")
    @classmethod
    def require_private_pii_key(cls, value: str) -> str:
        try:
            raw = base64.b64decode(value, validate=True)
        except (binascii.Error, ValueError) as exc:
            raise ValueError("PII_ENCRYPTION_KEY_B64 must be valid base64") from exc
        if len(raw) != 32:
            raise ValueError("PII_ENCRYPTION_KEY_B64 must decode to exactly 32 bytes")
        if raw[:16] == raw[16:]:
            raise ValueError("PII_ENCRYPTION_KEY_B64 must be a private random key")
        return value

    @field_validator("NEO4J_PASSWORD", "S3_ACCESS_KEY", "S3_SECRET_KEY")
    @classmethod
    def reject_unreplaced_credentials(cls, value: str) -> str:
        if value.startswith("replace_"):
            raise ValueError("Replace development credentials with private values before starting")
        return value

    @field_validator("POSTGRES_ADMIN_PASSWORD", "POSTGRES_APP_PASSWORD")
    @classmethod
    def reject_unreplaced_database_passwords(cls, value: str) -> str:
        if value.startswith("replace_"):
            raise ValueError("Replace development database passwords with private values before starting")
        return value

    @field_validator("CORS_ORIGINS")
    @classmethod
    def validate_cors_origins(cls, origins: list[str]) -> list[str]:
        normalized: list[str] = []
        for origin in origins:
            parsed = urlsplit(origin.strip())
            if (
                "*" in origin
                or parsed.scheme not in {"http", "https"}
                or not parsed.netloc
                or parsed.username is not None
                or parsed.password is not None
                or parsed.path not in {"", "/"}
                or parsed.query
                or parsed.fragment
            ):
                raise ValueError("CORS_ORIGINS must contain exact HTTP or HTTPS origins, not wildcards")
            normalized.append(f"{parsed.scheme}://{parsed.netloc}")
        if not normalized:
            raise ValueError("CORS_ORIGINS must contain at least one trusted origin")
        return list(dict.fromkeys(normalized))

    @field_validator("SEED_DEFAULT_PASSWORD")
    @classmethod
    def reject_unreplaced_seed_password(cls, value: str) -> str:
        if value and (value.startswith("replace_") or len(value) < 16):
            raise ValueError("SEED_DEFAULT_PASSWORD must be a private password of at least 16 characters")
        return value

    @field_validator("BOOTSTRAP_SUPER_ADMIN_PASSWORD", "BOOTSTRAP_TENANT_ADMIN_PASSWORD")
    @classmethod
    def reject_unreplaced_bootstrap_passwords(cls, value: str) -> str:
        if value and (value.startswith("replace_") or len(value) < 16):
            raise ValueError("Bootstrap passwords must be private values of at least 16 characters")
        return value

    @model_validator(mode="after")
    def database_urls_use_configured_passwords(self) -> "Settings":
        urls = (
            ("DATABASE_ADMIN_URL", self.DATABASE_ADMIN_URL, self.POSTGRES_ADMIN_PASSWORD),
            ("DATABASE_URL", self.DATABASE_URL, self.POSTGRES_APP_PASSWORD),
        )
        for name, url, expected_password in urls:
            if unquote(urlsplit(url).password or "") != expected_password:
                raise ValueError(f"{name} must use its matching PostgreSQL password")
        return self

    @model_validator(mode="after")
    def kafka_sasl_requires_credentials(self) -> "Settings":
        if self.KAFKA_SECURITY_PROTOCOL.startswith("SASL_"):
            if not all(
                (
                    self.KAFKA_SASL_MECHANISM,
                    self.KAFKA_SASL_USERNAME,
                    self.KAFKA_SASL_PASSWORD,
                )
            ):
                raise ValueError(
                    "KAFKA_SASL_MECHANISM, KAFKA_SASL_USERNAME, and "
                    "KAFKA_SASL_PASSWORD are required for SASL Kafka protocols"
                )
            if self.KAFKA_SASL_MECHANISM not in {
                "PLAIN",
                "SCRAM-SHA-256",
                "SCRAM-SHA-512",
            }:
                raise ValueError("Unsupported KAFKA_SASL_MECHANISM")
        elif any(
            (
                self.KAFKA_SASL_MECHANISM,
                self.KAFKA_SASL_USERNAME,
                self.KAFKA_SASL_PASSWORD,
            )
        ):
            raise ValueError(
                "Kafka SASL credentials can only be set with a SASL security protocol"
            )
        return self


settings = Settings()
