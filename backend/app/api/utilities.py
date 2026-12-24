from __future__ import annotations

import mimetypes

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.security import safe_stem, sanitize_filename
from app.processors.utilities.zip_ops import (
    create_zip_archive,
    extract_single_zip_entry,
    inspect_zip_archive,
)
from app.schemas.common import ProcessResult
from app.services.artifact_service import compute_reduction, store_artifact
from app.services.history_service import record_history

router = APIRouter(prefix="/api/utilities", tags=["utilities"])


@router.post("/create-zip", response_model=ProcessResult)
async def api_create_zip(
    files: list[UploadFile] = File(...),
    archive_name: str = Form("filenest_archive"),
) -> ProcessResult:
    settings = get_settings()
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one file.")
    if len(files) > settings.filenest_max_batch_files:
        raise HTTPException(status_code=400, detail=f"Maximum {settings.filenest_max_batch_files} files per archive.")

    loaded: list[tuple[bytes, str]] = []
    total_size = 0
    for f in files:
        name = sanitize_filename(f.filename, "file")
        data = await f.read()
        if not data:
            continue
        if len(data) > settings.max_file_size_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"File '{name}' exceeds the {settings.filenest_max_file_size_mb} MB limit.",
            )
        loaded.append((data, name))
        total_size += len(data)

    if not loaded:
        raise HTTPException(status_code=400, detail="All uploaded files were empty.")

    out_bytes, meta = await run_in_threadpool(create_zip_archive, loaded)
    out_name = f"{safe_stem(archive_name, 'filenest_archive')}.zip"
    artifact = store_artifact(out_bytes, out_name, "application/zip")
    reduction = compute_reduction(total_size, len(out_bytes))
    orig_label = loaded[0][1] if len(loaded) == 1 else f"{len(loaded)} files"

    job_id = record_history(
        original_filename=orig_label,
        tool_slug="create-zip",
        tool_name="Create ZIP Archive",
        category="utilities",
        status="completed",
        input_size_bytes=total_size,
        output_size_bytes=len(out_bytes),
        reduction_percent=reduction,
        output_filename=artifact.filename,
        engine="python-zipfile",
    )
    return ProcessResult(
        job_id=job_id,
        artifact_id=artifact.artifact_id,
        download_url=f"/api/files/{artifact.artifact_id}/download",
        filename=artifact.filename,
        mime_type="application/zip",
        original_filename=orig_label,
        original_size_bytes=total_size,
        output_size_bytes=len(out_bytes),
        reduction_percent=reduction,
        engine="python-zipfile",
        meta=meta,
    )


@router.post("/inspect-zip")
async def api_inspect_zip(file: UploadFile = File(...)) -> dict[str, object]:
    settings = get_settings()
    name = sanitize_filename(file.filename, "archive.zip")
    if not name.lower().endswith(".zip"):
        raise HTTPException(status_code=400, detail="Please upload a .zip archive file.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Uploaded ZIP file is empty.")
    if len(data) > settings.max_file_size_bytes:
        raise HTTPException(status_code=413, detail=f"ZIP exceeds {settings.filenest_max_file_size_mb} MB limit.")
    return await run_in_threadpool(inspect_zip_archive, data, name)


@router.post("/extract-zip-entry")
async def api_extract_zip_entry(
    file: UploadFile = File(...),
    entry_name: str = Form(...),
) -> dict[str, object]:
    settings = get_settings()
    name = sanitize_filename(file.filename, "archive.zip")
    data = await file.read()
    if not data or len(data) > settings.max_file_size_bytes:
        raise HTTPException(status_code=400, detail="Invalid or oversized ZIP file.")
    content, out_name = await run_in_threadpool(extract_single_zip_entry, data, name, entry_name)
    mime = mimetypes.guess_type(out_name)[0] or "application/octet-stream"
    artifact = store_artifact(content, out_name, mime)
    record_history(
        original_filename=f"{name}:{entry_name}",
        tool_slug="extract-zip",
        tool_name="Extract ZIP Archive",
        category="utilities",
        status="completed",
        input_size_bytes=len(data),
        output_size_bytes=len(content),
        output_filename=artifact.filename,
        engine="python-zipfile",
    )
    return {
        "artifact_id": artifact.artifact_id,
        "download_url": f"/api/files/{artifact.artifact_id}/download",
        "filename": artifact.filename,
        "size_bytes": len(content),
        "mime_type": mime,
    }
