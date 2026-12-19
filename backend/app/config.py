from functools import lru_cache
from urllib.parse import urlparse

from pydantic import AliasChoices, Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

ALLOWED_GITHUB_API_HOSTS = {"api.github.com"}
ALLOWED_GITHUB_WEB_HOSTS = {"github.com", "www.github.com"}


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    github_token: str = ""
    github_api_base: str = "https://api.github.com"
    llm_base_url: str = "https://api.groq.com/openai/v1"
    llm_api_key: str = Field("", validation_alias=AliasChoices("llm_api_key", "groq_api_key"))
    llm_model: str = "openai/gpt-oss-120b"
    local_embeddings: bool = True
    embedding_model: str = "BAAI/bge-small-en-v1.5"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    max_files: int = 35
    max_file_bytes: int = 120_000
    max_total_chars: int = 250_000
    max_tree_items: int = 5_000
    max_chunks: int = 1_200
    chunk_lines: int = 80
    chunk_overlap: int = 12
    request_timeout_seconds: float = 25.0
    connect_timeout_seconds: float = 8.0
    github_concurrency: int = 5
    database_path: str = "./data/repomind.db"
    chat_history_limit: int = 8
    analyze_rate_limit: int = 20
    analyze_rate_window_seconds: int = 600
    chat_rate_limit: int = 60
    chat_rate_window_seconds: int = 60
    log_level: str = "INFO"

    @field_validator("github_api_base")
    @classmethod
    def validate_github_api_base(cls, value: str) -> str:
        parsed = urlparse(value)
        if parsed.scheme != "https" or parsed.hostname not in ALLOWED_GITHUB_API_HOSTS:
            raise ValueError("GITHUB_API_BASE must be https://api.github.com")
        return value.rstrip("/")

    @property
    def cors_origin_list(self) -> list[str]:
        return [item.strip() for item in self.cors_origins.split(",") if item.strip()]

    @property
    def llm_configured(self) -> bool:
        return bool(self.llm_base_url.strip() and self.llm_api_key.strip() and self.llm_model.strip())

    @property
    def embeddings_configured(self) -> bool:
        from importlib.util import find_spec
        return self.local_embeddings and find_spec("sentence_transformers") is not None


@lru_cache
def get_settings() -> Settings:
    return Settings()
