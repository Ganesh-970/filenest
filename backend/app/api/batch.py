from __future__ import annotations

import json

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.security import (
    DOCX_EXTENSIONS,
    IMAGE_EXTENSIONS,
    MARKDOWN_EXTENSIONS,
    PDF_EXTENSIONS,
    PPTX_EXTENSIONS,
    TEXT_EXTENSIONS,
    XLSX_EXTENSIONS,
    read_validated_upload,
)
from app.schemas.common import BatchResult
from app.services.batch_service import run_batch_operation

router = APIRouter(prefix="/api/batch", tags=["batch"])

BATCH_ALLOWED = {
    "image-compress": IMAGE_EXTENSIONS,
    "image-convert": IMAGE_EXTENSIONS,
    "image-resize": IMAGE_EXTENSIONS,
    "pdf-compress": PDF_EXTENSIONS,
    "pdf-rotate": PDF_EXTENSIONS,
    "pdf-watermark": PDF_EXTENSIONS,
    "pdf-to-txt": PDF_EXTENSIONS,
    "office-to-pdf": DOCX_EXTENSIONS | PPTX_EXTENSIONS | XLSX_EXTENSIONS | TEXT_EXTENSIONS | MARKDOWN_EXTENSIONS,
}


@router.post("/process", response_model=BatchResult)
async def api_batch_process(
    files: list[UploadFile] = File(...),
    operation: str = Form(...),
    options_json: str = Form("{}"),
) -> BatchResult:
    settings = get_settings()
    op = operation.strip().lower()
    if op not in BATCH_ALLOWED:
        raise HTTPException(
            status_code=400,
            detail=f"Unsupported batch operation '{operation}'. Supported: {', '.join(sorted(BATCH_ALLOWED))}.",
        )
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one file for batch processing.")
    if len(files) > settings.filenest_max_batch_files:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {settings.filenest_max_batch_files} files per batch.",
        )

    try:
        options = json.loads(options_json) if options_json.strip() else {}
        if not isinstance(options, dict):
            options = {}
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid batch options JSON.") from exc

    allowed = BATCH_ALLOWED[op]
    loaded: list[tuple[bytes, str, str]] = []
    for f in files:
        data, name, ext = await read_validated_upload(f, allowed)
        loaded.append((data, name, ext))

    return await run_in_threadpool(run_batch_operation, loaded, op, options)
