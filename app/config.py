"""Application configuration loaded from environment variables (.env)."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    sqlite_db_path: Path = Path("data/scouting.db")
    checkpoint_db_path: Path = Path("data/checkpoints.db")
    chroma_db_path: Path = Path("data/chroma")
    knowledge_base_dir: Path = Path("knowledge_base")

    # FastAPI Server & CORS (Module 4 & Module 5 Next.js frontend)
    api_host: str = "127.0.0.1"
    api_port: int = 8000
    cors_origins: list[str] = [
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
