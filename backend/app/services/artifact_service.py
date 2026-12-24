from __future__ import annotations

import json
import re
import time
import uuid
from dataclasses import dataclass
from pathlib import Path

from fastapi import HTTPException

from app.core.config import get_settings
from app.core.security import ensure_within_dir, sanitize_filename

_ID_RE = re.compile(r"^[a-f0-9]{32}$")


@dataclass
class StoredArtifact:
    artifact_id: str
    filename: str
    mime_type: str
    size_bytes: int
    path: Path
    created_at: float


def cleanup_expired_artifacts() -> int:
    """Delete expired artifact files and their metadata sidecars."""
    settings = get_settings()
    ttl_seconds = settings.filenest_artifact_ttl_minutes * 60
    now = time.time()
    removed = 0
    for meta_file in settings.artifacts_dir.glob("*.json"):
        try:
            age = now - meta_file.stat().st_mtime
            if age > ttl_seconds:
                artifact_id = meta_file.stem
                meta = json.loads(meta_file.read_text(encoding="utf-8"))
                data_path = settings.artifacts_dir / str(meta.get("stored_name", ""))
                if data_path.is_file():
                    data_path.unlink(missing_ok=True)
                meta_file.unlink(missing_ok=True)
                # Also remove cached AI doc text if stored with same convention
                if _ID_RE.match(artifact_id):
                    removed += 1
        except OSError:
            continue
        except json.JSONDecodeError:
            meta_file.unlink(missing_ok=True)
    # Clean orphaned .bin files older than TTL
    for data_file in settings.artifacts_dir.glob("*.bin"):
        try:
            if (now - data_file.stat().st_mtime) > ttl_seconds:
                data_file.unlink(missing_ok=True)
        except OSError:
            continue
    return removed


def store_artifact(content: bytes, filename: str, mime_type: str) -> StoredArtifact:
    """Persist generated output bytes temporarily for download."""
    cleanup_expired_artifacts()
    settings = get_settings()

    artifact_id = uuid.uuid4().hex
    clean_name = sanitize_filename(filename, fallback="output")
    stored_name = f"{artifact_id}.bin"
    data_path = ensure_within_dir(settings.artifacts_dir / stored_name, settings.artifacts_dir)
    meta_path = ensure_within_dir(settings.artifacts_dir / f"{artifact_id}.json", settings.artifacts_dir)

    data_path.write_bytes(content)
    meta = {
        "artifact_id": artifact_id,
        "filename": clean_name,
        "mime_type": mime_type,
        "size_bytes": len(content),
        "stored_name": stored_name,
        "created_at": time.time(),
    }
    meta_path.write_text(json.dumps(meta), encoding="utf-8")

    return StoredArtifact(
        artifact_id=artifact_id,
        filename=clean_name,
        mime_type=mime_type,
        size_bytes=len(content),
        path=data_path,
        created_at=float(meta["created_at"]),
    )


def get_artifact(artifact_id: str) -> StoredArtifact:
    """Retrieve a temporary artifact by ID, enforcing format and TTL checks."""
    if not _ID_RE.match(artifact_id or ""):
        raise HTTPException(status_code=400, detail="Invalid artifact identifier.")

    cleanup_expired_artifacts()
    settings = get_settings()
    meta_path = ensure_within_dir(settings.artifacts_dir / f"{artifact_id}.json", settings.artifacts_dir)
    if not meta_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="This file has expired or does not exist. Please re-run the tool to generate a fresh download.",
        )
    try:
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
    except (json.JSONDecodeError, OSError) as exc:
        raise HTTPException(status_code=404, detail="Artifact metadata could not be read.") from exc

    data_path = ensure_within_dir(
        settings.artifacts_dir / str(meta.get("stored_name", "")),
        settings.artifacts_dir,
    )
    if not data_path.is_file():
        raise HTTPException(status_code=404, detail="Artifact file is no longer available.")

    return StoredArtifact(
        artifact_id=artifact_id,
        filename=str(meta["filename"]),
        mime_type=str(meta["mime_type"]),
        size_bytes=int(meta["size_bytes"]),
        path=data_path,
        created_at=float(meta.get("created_at", 0.0)),
    )


def get_storage_stats() -> tuple[int, int]:
    """Return (temp_storage_bytes, active_artifact_count)."""
    cleanup_expired_artifacts()
    settings = get_settings()
    total_bytes = 0
    count = 0
    for meta_file in settings.artifacts_dir.glob("*.json"):
        count += 1
        try:
            meta = json.loads(meta_file.read_text(encoding="utf-8"))
            total_bytes += int(meta.get("size_bytes", 0))
        except Exception:
            continue
    return total_bytes, count


def compute_reduction(original_bytes: int, output_bytes: int) -> float:
    if original_bytes <= 0:
        return 0.0
    return round(((original_bytes - output_bytes) / original_bytes) * 100.0, 1)
