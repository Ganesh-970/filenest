from __future__ import annotations

import re
import zipfile
from io import BytesIO
from pathlib import Path

from fastapi import HTTPException, UploadFile

from app.core.config import get_settings

PDF_EXTENSIONS = {".pdf"}
IMAGE_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff", ".tif", ".gif"}
DOCX_EXTENSIONS = {".docx"}
PPTX_EXTENSIONS = {".pptx"}
XLSX_EXTENSIONS = {".xlsx"}
TEXT_EXTENSIONS = {".txt"}
MARKDOWN_EXTENSIONS = {".md", ".markdown"}
ZIP_EXTENSIONS = {".zip"}

_SAFE_NAME_RE = re.compile(r"[^A-Za-z0-9._-]+")
_CONTROL_CHARS_RE = re.compile(r"[\x00-\x1f\x7f]")
_WINDOWS_RESERVED_NAMES = {
    "CON",
    "PRN",
    "AUX",
    "NUL",
    *(f"COM{i}" for i in range(1, 10)),
    *(f"LPT{i}" for i in range(1, 10)),
}


def sanitize_filename(filename: str | None, fallback: str = "file") -> str:
    """Return a clean filename with no directory traversal or reserved OS names."""
    cleaned = _CONTROL_CHARS_RE.sub("", filename or "")
    raw = cleaned.replace("\\", "/").split("/")[-1].strip()
    if not raw or raw in {".", ".."}:
        return fallback
    stem = Path(raw).stem
    suffix = Path(raw).suffix.lower()
    clean_stem = _SAFE_NAME_RE.sub("_", stem).strip("._-") or fallback
    if clean_stem.split(".")[0].upper() in _WINDOWS_RESERVED_NAMES:
        clean_stem = f"file_{clean_stem}"
    clean_stem = clean_stem[:100]
    clean_suffix = re.sub(r"[^a-z0-9.]", "", suffix)[:12]
    if clean_suffix == ".":
        clean_suffix = ""
    return f"{clean_stem}{clean_suffix}" if clean_suffix else clean_stem


def safe_stem(filename: str | None, fallback: str = "output") -> str:
    return Path(sanitize_filename(filename, fallback)).stem or fallback


def ensure_within_dir(path: Path, base_dir: Path) -> Path:
    resolved = path.resolve()
    base_resolved = base_dir.resolve()
    if base_resolved not in resolved.parents and resolved != base_resolved:
        raise HTTPException(status_code=400, detail="Invalid file path detected.")
    return resolved


def get_extension(filename: str | None) -> str:
    return Path((filename or "").replace("\\", "/").split("/")[-1]).suffix.lower()


def validate_magic_bytes(content: bytes, ext: str) -> None:
    """Verify basic file signatures so spoofed extensions are caught early."""
    if not content:
        raise HTTPException(status_code=400, detail="Uploaded file is empty (0 bytes).")

    if ext == ".pdf":
        if not content[:1024].lstrip().startswith(b"%PDF-"):
            raise HTTPException(
                status_code=400,
                detail="File does not appear to be a valid PDF document (missing %PDF- header).",
            )
    elif ext in {".jpg", ".jpeg"}:
        if not content.startswith(b"\xff\xd8\xff"):
            raise HTTPException(status_code=400, detail="File is not a valid JPEG image.")
    elif ext == ".png":
        if not content.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(status_code=400, detail="File is not a valid PNG image.")
    elif ext == ".webp":
        if not (len(content) >= 12 and content[:4] == b"RIFF" and content[8:12] == b"WEBP"):
            raise HTTPException(status_code=400, detail="File is not a valid WEBP image.")
    elif ext == ".gif":
        if not (content.startswith(b"GIF87a") or content.startswith(b"GIF89a")):
            raise HTTPException(status_code=400, detail="File is not a valid GIF image.")
    elif ext == ".bmp":
        if not content.startswith(b"BM"):
            raise HTTPException(status_code=400, detail="File is not a valid BMP image.")
    elif ext in {".tiff", ".tif"}:
        if not (content.startswith(b"II*\x00") or content.startswith(b"MM\x00*")):
            raise HTTPException(status_code=400, detail="File is not a valid TIFF image.")
    elif ext in {".docx", ".pptx", ".xlsx"}:
        if not content.startswith(b"PK\x03\x04"):
            raise HTTPException(
                status_code=400,
                detail=f"File is not a valid Office Open XML ({ext}) archive. Legacy binary formats (.doc/.ppt/.xls) require conversion first.",
            )
        try:
            with zipfile.ZipFile(BytesIO(content)) as zf:
                names = set(zf.namelist())
                if "[Content_Types].xml" not in names:
                    raise HTTPException(status_code=400, detail=f"Corrupt or invalid {ext} archive.")
        except zipfile.BadZipFile as exc:
            raise HTTPException(status_code=400, detail=f"Corrupt {ext} file: unable to open archive.") from exc
    elif ext == ".zip":
        if not content.startswith((b"PK\x03\x04", b"PK\x05\x06")):
            raise HTTPException(status_code=400, detail="File is not a valid ZIP archive.")
        try:
            with zipfile.ZipFile(BytesIO(content)):
                pass
        except zipfile.BadZipFile as exc:
            raise HTTPException(status_code=400, detail="Corrupt ZIP archive.") from exc
    elif ext in {".txt", ".md", ".markdown"}:
        if b"\x00" in content[:4096]:
            raise HTTPException(status_code=400, detail="Text file appears to contain binary data.")


async def read_streamed_bytes(
    upload: UploadFile,
    max_bytes: int,
    safe_name: str = "file",
    *,
    allow_empty: bool = False,
) -> bytes:
    """Read an UploadFile in 1 MiB chunks and abort early with 413 if it exceeds max_bytes."""
    chunks: list[bytes] = []
    total = 0
    chunk_size = 1024 * 1024
    while True:
        chunk = await upload.read(chunk_size)
        if not chunk:
            break
        total += len(chunk)
        if total > max_bytes:
            max_mb = round(max_bytes / (1024 * 1024), 1)
            raise HTTPException(
                status_code=413,
                detail=f"File '{safe_name}' exceeds the maximum allowed size of {max_mb} MB.",
            )
        chunks.append(chunk)

    data = b"".join(chunks)
    if total == 0 and not allow_empty:
        raise HTTPException(status_code=400, detail=f"File '{safe_name}' is empty (0 bytes).")
    return data


async def read_validated_upload(
    upload: UploadFile,
    allowed_extensions: set[str],
    *,
    max_bytes: int | None = None,
    check_magic: bool = True,
) -> tuple[bytes, str, str]:
    """Read, size-check, extension-check, and signature-check an UploadFile.

    Returns (content_bytes, sanitized_filename, lower_extension).
    """
    settings = get_settings()
    limit = max_bytes if max_bytes is not None else settings.max_file_size_bytes

    safe_name = sanitize_filename(upload.filename)
    ext = get_extension(safe_name)
    if ext not in allowed_extensions:
        allowed_str = ", ".join(sorted(e.lstrip(".").upper() for e in allowed_extensions))
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported file format '{ext or 'unknown'}' for '{safe_name}'. Allowed formats: {allowed_str}.",
        )

    data = await read_streamed_bytes(upload, limit, safe_name)

    if check_magic:
        validate_magic_bytes(data, ext)

    return data, safe_name, ext
