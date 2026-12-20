from pathlib import Path
from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

_parents = Path(__file__).resolve().parents
ROOT_DIR = _parents[4] if len(_parents) > 4 else _parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(ROOT_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    DATABASE_URL: str = "postgresql+asyncpg://ubo_app:ubo_app_dev_pass@localhost:5432/ubo"
    DATABASE_ADMIN_URL: str = "postgresql+asyncpg://ubo_admin:ubo_admin_dev_pass@localhost:5432/ubo"
    NEO4J_URI: str = "bolt://localhost:7687"
    NEO4J_USER: str = "neo4j"
    NEO4J_PASSWORD: str = "ubo_neo4j_dev_pass"
    REDIS_URL: str = "redis://localhost:6379/0"
    KAFKA_BOOTSTRAP_SERVERS: str = "localhost:19092"
    JWT_SECRET_KEY: str = Field(min_length=32)
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 15
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    PII_ENCRYPTION_KEY_B64: str = "MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="

    S3_ENDPOINT: str = "http://localhost:9000"
    S3_ACCESS_KEY: str = "ubo_minio"
    S3_SECRET_KEY: str = "ubo_minio_dev_pass"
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


settings = Settings()
