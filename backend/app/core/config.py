"""Application configuration loaded from environment variables."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Centralized settings without hardcoded credentials or model IDs."""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Application
    app_env: str = "development"
    app_name: str = "Lensly"
    secret_key: str = "lensly-dev-secret-key-change-me-32-chars"
    frontend_url: str = "http://localhost:5173"
    backend_url: str = "http://localhost:8000"
    api_v1_prefix: str = "/api/v1"

    # MongoDB
    mongodb_uri: str = "mongodb://localhost:27017"
    database_name: str = "lensly"
    use_mock_db: bool = False

    # Qdrant
    qdrant_url: str = "http://localhost:6333"
    qdrant_api_key: str = ""
    qdrant_local_path: str = ".data/qdrant"
    qdrant_text_collection: str = "eyewear_text"
    qdrant_image_collection: str = "eyewear_images"

    # Lenskart via api.sh
    apish_base_url: str = "https://api.api.sh"
    apish_api_key: str = ""

    # OpenRouter Chat LLM
    openrouter_base_url: str = "https://openrouter.ai/api/v1"
    openrouter_api_key: str = ""
    openrouter_model: str = "nvidia/nemotron-3.5-lightning:free"
    openrouter_fallback_model: str = "openrouter/free"

    # OpenAI Image Generation
    openai_api_key: str = ""
    openai_image_model: str = "gpt-image-2"
    openai_image_quality: str = "medium"

    # Embeddings
    embedding_mode: Literal["auto", "local", "hash"] = "auto"
    bge_model_name: str = "BAAI/bge-small-en-v1.5"
    openclip_model_name: str = "ViT-B-32"
    openclip_pretrained: str = "laion2b_s34b_b79k"

    # Storage
    storage_provider: str = "local"
    storage_local_dir: str = "./storage"
    storage_bucket: str = "lensly-private"
    storage_access_key: str = ""
    storage_secret_key: str = ""
    signed_url_ttl_seconds: int = 900
    image_retention_days: int = 30
    cloud_storage_upload_url: str = "https://drive-edge-cache.karan9302451907.workers.dev/api/v1/media/upload"
    cloud_storage_api_key: str = ""
    cloud_storage_api_secret: str = ""
    cloud_storage_timeout_seconds: float = 30.0
    max_video_upload_mb: int = 50

    # Security & Rate Limits
    access_token_expire_minutes: int = 30
    refresh_token_expire_days: int = 7
    rate_limit_upload_per_min: int = 20
    rate_limit_tryon_per_min: int = 5
    max_upload_mb: int = 8

    @property
    def storage_root(self) -> Path:
        return Path(self.storage_local_dir).resolve()

    @property
    def cloud_storage_configured(self) -> bool:
        return bool(
            self.cloud_storage_upload_url.strip()
            and self.cloud_storage_api_key.strip()
            and self.cloud_storage_api_secret.strip()
            and "your_api_secret_here" not in self.cloud_storage_api_secret
        )


@lru_cache
def get_settings() -> Settings:
    """Return cached settings instance."""
    return Settings()
