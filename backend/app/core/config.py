from __future__ import annotations

import os
import shutil
from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    """Application settings loaded from environment variables or backend/.env."""

    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).resolve().parents[2] / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    filenest_env: str = "development"
    filenest_host: str = "127.0.0.1"
    filenest_port: int = 8000
    filenest_cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"

    filenest_max_file_size_mb: int = 50
    filenest_max_batch_files: int = 20
    filenest_artifact_ttl_minutes: int = 30
    filenest_data_dir: str = ""
    filenest_temp_dir: str = ""

    libreoffice_path: str = ""

    ai_provider: str = "auto"
    openai_api_key: str = ""
    openai_base_url: str = "https://api.openai.com/v1"
    openai_model: str = "gpt-4o-mini"

    gemini_api_key: str = ""
    gemini_model: str = "gemini-2.0-flash"

    anthropic_api_key: str = ""
    anthropic_model: str = "claude-3-5-haiku-latest"

    @property
    def backend_root(self) -> Path:
        return Path(__file__).resolve().parents[2]

    @property
    def data_dir(self) -> Path:
        path = Path(self.filenest_data_dir) if self.filenest_data_dir else self.backend_root / "data"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def temp_dir(self) -> Path:
        path = Path(self.filenest_temp_dir) if self.filenest_temp_dir else self.backend_root / "tmp"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def artifacts_dir(self) -> Path:
        path = self.temp_dir / "artifacts"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def db_path(self) -> Path:
        return self.data_dir / "filenest.db"

    @property
    def max_file_size_bytes(self) -> int:
        return self.filenest_max_file_size_mb * 1024 * 1024

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.filenest_cors_origins.split(",") if o.strip()]

    def detect_libreoffice(self) -> str | None:
        if self.libreoffice_path and Path(self.libreoffice_path).is_file():
            return self.libreoffice_path
        for name in ("soffice", "libreoffice"):
            found = shutil.which(name)
            if found:
                return found
        candidates = [
            r"C:\Program Files\LibreOffice\program\soffice.exe",
            r"C:\Program Files (x86)\LibreOffice\program\soffice.exe",
            "/usr/bin/soffice",
            "/usr/lib/libreoffice/program/soffice",
            "/Applications/LibreOffice.app/Contents/MacOS/soffice",
        ]
        for candidate in candidates:
            if os.path.isfile(candidate):
                return candidate
        return None

    def resolve_ai_provider(self) -> dict[str, str | bool]:
        pref = (self.ai_provider or "auto").strip().lower()
        has_openai = bool(self.openai_api_key.strip())
        has_gemini = bool(self.gemini_api_key.strip())
        has_anthropic = bool(self.anthropic_api_key.strip())

        if pref == "openai":
            return {"configured": has_openai, "provider": "openai", "model": self.openai_model}
        if pref == "gemini":
            return {"configured": has_gemini, "provider": "gemini", "model": self.gemini_model}
        if pref == "anthropic":
            return {"configured": has_anthropic, "provider": "anthropic", "model": self.anthropic_model}

        if has_openai:
            return {"configured": True, "provider": "openai", "model": self.openai_model}
        if has_gemini:
            return {"configured": True, "provider": "gemini", "model": self.gemini_model}
        if has_anthropic:
            return {"configured": True, "provider": "anthropic", "model": self.anthropic_model}
        return {"configured": False, "provider": "none", "model": ""}


@lru_cache
def get_settings() -> Settings:
    return Settings()
