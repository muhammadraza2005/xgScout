"""Application configuration loaded from environment variables (.env)."""

from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.5-flash"

    sqlite_db_path: Path = Path("data/scouting.db")
    chroma_db_path: Path = Path("data/chroma")
    knowledge_base_dir: Path = Path("knowledge_base")

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )


settings = Settings()
