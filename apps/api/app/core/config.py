from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict
from pydantic import Field

class Settings(BaseSettings):
    PROJECT_NAME: str = "PDFNext API"
    VERSION: str = "0.1.0"
    API_V1_STR: str = "/api/v1"
    ENVIRONMENT: str = Field(default="development")

    # Security
    SECRET_KEY: str = Field(default="dev-insecure-secret-key-change-in-production")
    GUEST_TOKEN_SECRET: str = Field(default="dev-guest-token-secret-change-in-production")
    ALLOWED_ORIGINS: List[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Database & Redis
    DATABASE_URL: str = Field(
        default="postgresql+psycopg://postgres:postgres@localhost:5432/pdfflow"
    )
    REDIS_URL: str = Field(default="redis://localhost:6379/0")

    # Storage
    STORAGE_ROOT: str = Field(default="./storage/tmp")
    GUEST_FILE_RETENTION_MINUTES: int = 60

    # Razorpay Billing
    RAZORPAY_KEY_ID: str = Field(default="rzp_test_placeholder")
    RAZORPAY_KEY_SECRET: str = Field(default="rzp_secret_placeholder")
    RAZORPAY_WEBHOOK_SECRET: str = Field(default="rzp_webhook_secret_placeholder")

    # Optional Adobe PDF Services API (Pro Tier PDF-to-Word)
    PDF_SERVICES_CLIENT_ID: str = Field(default="")
    PDF_SERVICES_CLIENT_SECRET: str = Field(default="")
    ADOBE_MONTHLY_LIMIT: int = Field(default=490)

    # Site & Support Email (optional env defaults; can also be configured in Admin Panel)
    SITE_NAME: str = Field(default="PDFNext")
    SITE_URL: str = Field(default="http://localhost:3000")
    NEXT_PUBLIC_APP_URL: str = Field(default="http://localhost:3000")

    # Authentication & Google OAuth 2.0 / OIDC (no Drive scopes requested here)
    AUTH_SECRET: str = Field(default="")
    GOOGLE_CLIENT_ID: str = Field(default="")
    GOOGLE_CLIENT_SECRET: str = Field(default="")
    GOOGLE_OAUTH_REDIRECT_URI: str = Field(default="")
    AUTH_VERIFY_EMAIL_TTL_HOURS: int = Field(default=24)
    AUTH_RESET_TOKEN_TTL_MINUTES: int = Field(default=30)
    AUTH_RESEND_COOLDOWN_SECONDS: int = Field(default=60)
    AUTH_RECENT_REAUTH_MINUTES: int = Field(default=15)

    SMTP_HOST: str = Field(default="")
    SMTP_PORT: int = Field(default=587)
    SMTP_ENCRYPTION: str = Field(default="starttls")
    SMTP_USERNAME: str = Field(default="")
    SMTP_PASSWORD: str = Field(default="")
    SMTP_FROM_NAME: str = Field(default="PDFNext Support")
    SMTP_FROM_EMAIL: str = Field(default="")
    SUPPORT_ADMIN_EMAIL: str = Field(default="")

    # Centralized Email Provider (smtp | resend)
    EMAIL_PROVIDER: str = Field(default="smtp")
    EMAIL_FROM_NAME: str = Field(default="PDFNext")
    EMAIL_FROM_ADDRESS: str = Field(default="")
    EMAIL_REPLY_TO: str = Field(default="")
    EMAIL_API_KEY: str = Field(default="")
    EMAIL_WEBHOOK_SECRET: str = Field(default="")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore",
    )

settings = Settings()
