from __future__ import annotations

import re
import stat
import zipfile
from io import BytesIO
from pathlib import PurePosixPath

from fastapi import HTTPException

from app.core.security import sanitize_filename

MAX_ZIP_ENTRIES = 100
MAX_TOTAL_UNCOMPRESSED_BYTES = 120 * 1024 * 1024  # 120 MB zip-bomb guard
MAX_COMPRESSION_RATIO = 100.0
RATIO_CHECK_MIN_BYTES = 1024 * 1024  # Only enforce ratio guard above 1 MiB
_NESTED_ARCHIVE_EXTS = {".zip", ".tar", ".gz", ".tgz", ".bz2", ".xz", ".7z", ".rar"}
_DRIVE_PREFIX_RE = re.compile(r"^[A-Za-z]:")


def _is_zip_symlink(info: zipfile.ZipInfo) -> bool:
    """Return True if the ZIP entry's external UNIX mode marks it as a symbolic link."""
    unix_mode = (info.external_attr or 0) >> 16
    return stat.S_ISLNK(unix_mode)


def _check_compression_ratio(uncompressed_bytes: int, compressed_bytes: int) -> None:
    if uncompressed_bytes <= RATIO_CHECK_MIN_BYTES:
        return
    ratio = uncompressed_bytes / max(compressed_bytes, 1)
    if ratio > MAX_COMPRESSION_RATIO:
        raise HTTPException(
            status_code=413,
            detail=(
                f"Archive rejected: extreme compression ratio ({ratio:.0f}:1 exceeds "
                f"{MAX_COMPRESSION_RATIO:.0f}:1 safety threshold)."
            ),
        )


def create_zip_archive(files: list[tuple[bytes, str]]) -> tuple[bytes, dict[str, object]]:
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one file to archive.")

    buf = BytesIO()
    used: set[str] = set()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for data, raw_name in files:
            base_safe = sanitize_filename(raw_name, "file")
            candidate = base_safe
            counter = 2
            while candidate in used:
                p = PurePosixPath(base_safe)
                candidate = f"{p.stem}_{counter}{p.suffix}"
                counter += 1
            used.add(candidate)
            zf.writestr(candidate, data)

    out_bytes = buf.getvalue()
    return out_bytes, {"file_count": len(files), "compression": "DEFLATE"}


def safe_zip_entry_name(name: str) -> str:
    """Normalize archive entry names by stripping drives, leading slashes, and traversal segments."""
    cleaned = _DRIVE_PREFIX_RE.sub("", name.replace("\\", "/")).lstrip("/")
    parts = [p for p in cleaned.split("/") if p and p not in {".", ".."}]
    return "/".join(parts)


def inspect_zip_archive(zip_bytes: bytes, filename: str) -> dict[str, object]:
    if not zip_bytes.startswith((b"PK\x03\x04", b"PK\x05\x06")):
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
            total_compressed = sum(i.compress_size for i in infos)
            if total_uncompressed > MAX_TOTAL_UNCOMPRESSED_BYTES:
                raise HTTPException(
                    status_code=413,
                    detail="ZIP uncompressed contents exceed the 120 MB safety limit.",
                )
            _check_compression_ratio(total_uncompressed, total_compressed)

            entries = []
            seen_names: set[str] = set()
            duplicate_count = 0
            contains_symlinks = False
            contains_nested_archives = False

            for info in infos:
                rel = safe_zip_entry_name(info.filename)
                if not rel:
                    continue
                _check_compression_ratio(info.file_size, info.compress_size)
                is_symlink = _is_zip_symlink(info)
                is_nested = PurePosixPath(rel).suffix.lower() in _NESTED_ARCHIVE_EXTS
                is_duplicate = rel in seen_names
                seen_names.add(rel)
                if is_duplicate:
                    duplicate_count += 1
                if is_symlink:
                    contains_symlinks = True
                if is_nested:
                    contains_nested_archives = True

                entries.append(
                    {
                        "name": rel,
                        "size_bytes": info.file_size,
                        "compressed_bytes": info.compress_size,
                        "encrypted": bool(info.flag_bits & 0x1),
                        "symlink": is_symlink,
                        "nested_archive": is_nested,
                        "duplicate": is_duplicate,
                    }
                )
            return {
                "filename": filename,
                "entry_count": len(entries),
                "total_uncompressed_bytes": total_uncompressed,
                "contains_symlinks": contains_symlinks,
                "contains_nested_archives": contains_nested_archives,
                "duplicate_count": duplicate_count,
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
            infos = [i for i in zf.infolist() if not i.is_dir()]
            if len(infos) > MAX_ZIP_ENTRIES:
                raise HTTPException(
                    status_code=400,
                    detail=f"ZIP archive has {len(infos)} files (max supported: {MAX_ZIP_ENTRIES}).",
                )
            for info in infos:
                if safe_zip_entry_name(info.filename) == safe_target:
                    if _is_zip_symlink(info):
                        raise HTTPException(
                            status_code=400,
                            detail="Symbolic links inside archives are blocked for security.",
                        )
                    if info.flag_bits & 0x1:
                        raise HTTPException(
                            status_code=400,
                            detail="Encrypted ZIP entries are not supported for browser extraction.",
                        )
                    if info.file_size > MAX_TOTAL_UNCOMPRESSED_BYTES:
                        raise HTTPException(status_code=413, detail="Entry exceeds 120 MB safety limit.")
                    _check_compression_ratio(info.file_size, info.compress_size)

                    # Stream actual decompressed bytes to defeat spoofed ZIP headers / ZIP bombs
                    chunks: list[bytes] = []
                    total_read = 0
                    with zf.open(info, "r") as entry_fp:
                        while True:
                            chunk = entry_fp.read(65536)
                            if not chunk:
                                break
                            total_read += len(chunk)
                            if total_read > MAX_TOTAL_UNCOMPRESSED_BYTES:
                                raise HTTPException(
                                    status_code=413,
                                    detail="Extracted data exceeds 120 MB safety limit.",
                                )
                            _check_compression_ratio(total_read, info.compress_size)
                            chunks.append(chunk)
                    return b"".join(chunks), sanitize_filename(PurePosixPath(safe_target).name, "extracted")
    except zipfile.BadZipFile as exc:
        raise HTTPException(status_code=400, detail=f"Corrupt ZIP archive '{filename}'.") from exc

    raise HTTPException(status_code=404, detail=f"Entry '{safe_target}' was not found in the archive.")
