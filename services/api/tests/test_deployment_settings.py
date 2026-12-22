import base64

import pytest
from pydantic import ValidationError

from app.core.config import Settings
from app.services.kafka_producer import producer_options


def _settings_values() -> dict[str, object]:
    admin_password = "render-admin-secret-123456"
    app_password = "render-app-secret-123456"
    return {
        "DATABASE_URL": (
            f"postgresql+asyncpg://ubo_app:{app_password}@db.example/ubo"
        ),
        "DATABASE_ADMIN_URL": (
            f"postgresql+asyncpg://ubo_admin:{admin_password}@db.example/ubo"
        ),
        "POSTGRES_ADMIN_PASSWORD": admin_password,
        "POSTGRES_APP_PASSWORD": app_password,
        "NEO4J_PASSWORD": "private-neo4j-secret",
        "JWT_SECRET_KEY": "j" * 64,
        "PII_ENCRYPTION_KEY_B64": base64.b64encode(bytes(range(32))).decode(),
        "S3_ACCESS_KEY": "private-access",
        "S3_SECRET_KEY": "private-storage-secret",
    }


def test_settings_accept_provider_passwords_and_exact_cors_origins():
    settings = Settings(
        _env_file=None,
        **_settings_values(),
        CORS_ORIGINS=["https://ubo-demo.vercel.app"],
    )

    assert settings.POSTGRES_ADMIN_PASSWORD == "render-admin-secret-123456"
    assert settings.CORS_ORIGINS == ["https://ubo-demo.vercel.app"]


@pytest.mark.parametrize(
    "origin",
    [
        "*",
        "https://*.vercel.app",
        "https://example.com/path",
        "ftp://example.com",
    ],
)
def test_settings_reject_unsafe_cors_origins(origin: str):
    with pytest.raises(ValidationError, match="CORS_ORIGINS"):
        Settings(_env_file=None, **_settings_values(), CORS_ORIGINS=[origin])


def test_sasl_ssl_kafka_producer_uses_tls_and_configured_credentials():
    settings = Settings(
        _env_file=None,
        **_settings_values(),
        KAFKA_BOOTSTRAP_SERVERS="broker.example:9093",
        KAFKA_SECURITY_PROTOCOL="SASL_SSL",
        KAFKA_SASL_MECHANISM="SCRAM-SHA-512",
        KAFKA_SASL_USERNAME="broker-user",
        KAFKA_SASL_PASSWORD="broker-password",
    )

    options = producer_options(settings)

    assert options["security_protocol"] == "SASL_SSL"
    assert options["sasl_mechanism"] == "SCRAM-SHA-512"
    assert options["sasl_plain_username"] == "broker-user"
    assert options["sasl_plain_password"] == "broker-password"
    assert options["ssl_context"] is not None


def test_settings_reject_sasl_protocol_without_credentials():
    with pytest.raises(ValidationError, match="KAFKA_SASL_MECHANISM"):
        Settings(
            _env_file=None,
            **_settings_values(),
            KAFKA_SECURITY_PROTOCOL="SASL_SSL",
        )
