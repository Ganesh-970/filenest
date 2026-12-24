from __future__ import annotations

import zipfile
from io import BytesIO
from pathlib import PurePosixPath

from fastapi import HTTPException

from app.core.security import sanitize_filename

MAX_ZIP_ENTRIES = 100
MAX_TOTAL_UNCOMPRESSED_BYTES = 120 * 1024 * 1024  # 120 MB zip-bomb guard


def create_zip_archive(files: list[tuple[bytes, str]]) -> tuple[bytes, dict[str, object]]:
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one file to archive.")

    buf = BytesIO()
    used: dict[str, int] = {}
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for data, raw_name in files:
            safe = sanitize_filename(raw_name, "file")
            if safe in used:
                used[safe] += 1
                p = PurePosixPath(safe)
                safe = f"{p.stem}_{used[safe]}{p.suffix}"
            else:
                used[safe] = 1
            zf.writestr(safe, data)

    out_bytes = buf.getvalue()
    return out_bytes, {"file_count": len(files), "compression": "DEFLATE"}


def safe_zip_entry_name(name: str) -> str:
    cleaned = name.replace("\\", "/").lstrip("/")
    parts = [p for p in cleaned.split("/") if p and p not in {".", ".."}]
    return "/".join(parts)


def inspect_zip_archive(zip_bytes: bytes, filename: str) -> dict[str, object]:
    if not zip_bytes.startswith(b"PK"):
        raise HTTPException(status_code=400, detail=f"'{filename}' is not a valid ZIP archive.")

    try:
        with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
            infos = [i for i in zf.infolist() if not i.is_dir()]
            if len(infos) > MAX_ZIP_ENTRIES:
                raise HTTPException(
                    status_code=400,
                    detail=f"ZIP archive has {len(infos)} files (max supported: {MAX_ZIP_ENTRIES}).",
                )
            total_uncompressed = sum(i.file_size for i in infos)
            if total_uncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="ZIP uncompressed contents exceed the 120 MB safety limit.",
                )

            entries = []
            for info in infos:
                rel = safe_zip_entry_name(info.filename)
                if not rel:
                    continue
                entries.append(
                    {
                        "name": rel,
                        "size_bytes": info.file_size,
                        "compressed_bytes": info.compress_size,
                        "encrypted": bool(info.flag_bits & 0x1),
                    }
                )
            return {
                "filename": filename,
                "entry_count": len(entries),
                "total_uncompressed_bytes": total_uncompressed,
                "entries": entries,
            }
    except zipfile.BadZipFile as exc:
        raise HTTPException(status_code=400, detail=f"Corrupt ZIP archive '{filename}'.") from exc


def extract_single_zip_entry(zip_bytes: bytes, filename: str, target_name: str) -> tuple[bytes, str]:
    safe_target = safe_zip_entry_name(target_name)
    if not safe_target:
        raise HTTPException(status_code=400, detail="Invalid archive entry path.")
    try:
        with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
            total_read = 0
            for info in zf.infolist():
                if info.is_dir():
                    continue
                if safe_zip_entry_name(info.filename) == safe_target:
                    if info.flag_bits & 0x1:
                        raise HTTPException(
                            status_code=400,
                            detail="Encrypted ZIP entries are not supported for browser extraction.",
                        )
                    if info.file_size > MAX_TOTAL_UNCOMPRESSED_BYTES:
                        raise HTTPException(status_code=413, detail="Entry exceeds 120 MB safety limit.")
                    data = zf.read(info)
                    total_read += len(data)
                    if total_read > MAX_TOTAL_UNCOMPRESSED_BYTES:
                        raise HTTPException(status_code=413, detail="Extracted data exceeds safety limit.")
                    return data, sanitize_filename(PurePosixPath(safe_target).name, "extracted")
    except zipfile.BadZipFile as exc:
        raise HTTPException(status_code=400, detail=f"Corrupt ZIP archive '{filename}'.") from exc

    raise HTTPException(status_code=404, detail=f"Entry '{safe_target}' was not found in the archive.")
