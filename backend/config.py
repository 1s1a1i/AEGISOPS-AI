"""Environment-driven application configuration for AEGISOPS AI backend."""

from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import BaseModel, Field

from hindsight_memory import (
    DEFAULT_BANK_ID,
    DEFAULT_TIMEOUT_SECONDS,
    HindsightConfig,
)

BACKEND_DIR = Path(__file__).resolve().parent
PROJECT_ROOT = BACKEND_DIR.parent
DEFAULT_SQLITE_PATH = PROJECT_ROOT / "data" / "aegisops.db"
DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"


class ConfigError(RuntimeError):
    """Raised when required application configuration is missing or invalid."""


def _load_env_files(env_file: str | Path | None = None) -> None:
    if env_file is not None:
        load_dotenv(dotenv_path=env_file, override=True)
        return
    backend_env = BACKEND_DIR / ".env"
    root_env = PROJECT_ROOT / ".env"
    if backend_env.exists():
        load_dotenv(dotenv_path=backend_env, override=False)
    elif root_env.exists():
        load_dotenv(dotenv_path=root_env, override=False)
    else:
        load_dotenv(override=False)


class Settings(BaseModel):
    """Validated backend configuration loaded from environment variables."""

    app_name: str = "AEGISOPS AI"
    app_version: str = "0.1.0"
    environment: str = "development"
    host: str = "0.0.0.0"
    port: int = 8000
    cors_origins: list[str] = Field(
        default_factory=lambda: [
            "http://localhost:5173",
            "http://127.0.0.1:5173",
        ]
    )

    sqlite_db_path: Path = DEFAULT_SQLITE_PATH

    groq_api_key: str | None = Field(default=None, repr=False)
    groq_model: str = DEFAULT_GROQ_MODEL
    groq_timeout_seconds: float = 45.0

    hindsight_base_url: str | None = None
    hindsight_api_key: str | None = Field(default=None, repr=False)
    hindsight_bank_id: str = DEFAULT_BANK_ID
    hindsight_timeout_seconds: float = DEFAULT_TIMEOUT_SECONDS

    @classmethod
    def from_env(cls, env_file: str | Path | None = None) -> "Settings":
        """Load settings from environment variables and optional .env file."""
        _load_env_files(env_file)

        raw_origins = os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173",
        )
        cors_origins = [o.strip() for o in raw_origins.split(",") if o.strip()]
        for vercel_host_var in ("VERCEL_URL", "VERCEL_PROJECT_PRODUCTION_URL"):
            host_val = (os.getenv(vercel_host_var) or "").strip()
            if host_val:
                origin = host_val if host_val.startswith("http") else f"https://{host_val}"
                if origin not in cors_origins:
                    cors_origins.append(origin)

        raw_db_path = (os.getenv("SQLITE_DB_PATH") or "").strip()
        if raw_db_path:
            candidate = Path(raw_db_path).expanduser()
            sqlite_db_path = (
                candidate if candidate.is_absolute() else (BACKEND_DIR / candidate).resolve()
            )
        elif os.getenv("VERCEL"):
            sqlite_db_path = Path("/tmp/aegisops.db")
        else:
            sqlite_db_path = DEFAULT_SQLITE_PATH

        raw_groq_key = (os.getenv("GROQ_API_KEY") or "").strip()
        groq_api_key = raw_groq_key or None
        groq_model = (os.getenv("GROQ_MODEL") or DEFAULT_GROQ_MODEL).strip()

        raw_groq_timeout = (os.getenv("GROQ_TIMEOUT_SECONDS") or "").strip()
        groq_timeout_seconds = 45.0
        if raw_groq_timeout:
            try:
                groq_timeout_seconds = float(raw_groq_timeout)
            except ValueError as exc:
                raise ConfigError("GROQ_TIMEOUT_SECONDS must be a number.") from exc
            if groq_timeout_seconds <= 0:
                raise ConfigError("GROQ_TIMEOUT_SECONDS must be greater than zero.")

        raw_hs_url = (
            os.getenv("HINDSIGHT_BASE_URL") or os.getenv("HINDSIGHT_API_URL") or ""
        ).strip().rstrip("/")
        hindsight_base_url = raw_hs_url or None

        raw_hs_key = (os.getenv("HINDSIGHT_API_KEY") or "").strip()
        hindsight_api_key = raw_hs_key or None

        hindsight_bank_id = (
            os.getenv("HINDSIGHT_BANK_ID") or DEFAULT_BANK_ID
        ).strip() or DEFAULT_BANK_ID

        raw_hs_timeout = (os.getenv("HINDSIGHT_TIMEOUT_SECONDS") or "").strip()
        hindsight_timeout_seconds = DEFAULT_TIMEOUT_SECONDS
        if raw_hs_timeout:
            try:
                hindsight_timeout_seconds = float(raw_hs_timeout)
            except ValueError as exc:
                raise ConfigError(
                    "HINDSIGHT_TIMEOUT_SECONDS must be a number."
                ) from exc
            if hindsight_timeout_seconds <= 0:
                raise ConfigError(
                    "HINDSIGHT_TIMEOUT_SECONDS must be greater than zero."
                )

        raw_port = (os.getenv("PORT") or "8000").strip()
        try:
            port = int(raw_port)
        except ValueError as exc:
            raise ConfigError("PORT must be an integer.") from exc

        return cls(
            environment=(os.getenv("APP_ENV") or "development").strip(),
            host=(os.getenv("HOST") or "0.0.0.0").strip(),
            port=port,
            cors_origins=cors_origins,
            sqlite_db_path=sqlite_db_path,
            groq_api_key=groq_api_key,
            groq_model=groq_model,
            groq_timeout_seconds=groq_timeout_seconds,
            hindsight_base_url=hindsight_base_url,
            hindsight_api_key=hindsight_api_key,
            hindsight_bank_id=hindsight_bank_id,
            hindsight_timeout_seconds=hindsight_timeout_seconds,
        )

    def require_groq_api_key(self) -> str:
        """Return the Groq API key or raise ConfigError if missing."""
        if not self.groq_api_key:
            raise ConfigError(
                "GROQ_API_KEY environment variable is required for AI incident analysis."
            )
        return self.groq_api_key

    def to_hindsight_config(self) -> HindsightConfig:
        """Build a validated HindsightConfig from current settings."""
        if not self.hindsight_base_url:
            raise ConfigError(
                "HINDSIGHT_BASE_URL environment variable is required."
            )
        if not self.hindsight_base_url.startswith(("http://", "https://")):
            raise ConfigError(
                "HINDSIGHT_BASE_URL must start with 'http://' or 'https://'."
            )
        if "api.hindsight.ai" in self.hindsight_base_url and not self.hindsight_api_key:
            raise ConfigError(
                "HINDSIGHT_API_KEY is required when connecting to Hindsight Cloud."
            )
        return HindsightConfig(
            base_url=self.hindsight_base_url,
            api_key=self.hindsight_api_key,
            bank_id=self.hindsight_bank_id,
            timeout_seconds=self.hindsight_timeout_seconds,
        )


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return cached application settings loaded from environment."""
    return Settings.from_env()
