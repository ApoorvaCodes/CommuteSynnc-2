from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    # Postgres
    database_url: str = "postgresql+asyncpg://commutesync:commutesync@localhost:5432/commutesync"
    database_url_jobs: str | None = None

    # Redis
    redis_url: str = "redis://localhost:6379/0"

    # JWT
    jwt_signing_key_b64: str = "bWFnaWNkZW1vc2lnbmluZ2tleS1hdC1sZWFzdC0zMmNoYXJzLmJhc2U2NA=="
    jwt_issuer: str = "commutesync"
    jwt_audience: str = "commutesync-mobile"
    access_token_ttl_seconds: int = 3600
    refresh_token_ttl_days: int = 30

    # Tenancy
    allowed_email_domain_default: str = "bmsce.ac.in"

    # Email
    resend_api_key: str | None = None
    smtp_host: str | None = None
    smtp_port: int = 1025
    email_from: str = "noreply@commutesync.app"
    public_app_url: str = "http://localhost:5000"

    # Maps
    google_maps_server_key: str = ""
    mappls_client_id: str | None = None
    mappls_client_secret: str | None = None

    # FCM
    fcm_service_account_json_b64: str | None = None

    # Sentry
    sentry_dsn: str | None = None

    # Demo seed
    demo_seed: bool = False

    # Shared secret for /internal/cron/* endpoints called by GitHub Actions.
    internal_cron_token: str = "dev-cron-token-change-me"


settings = Settings()
