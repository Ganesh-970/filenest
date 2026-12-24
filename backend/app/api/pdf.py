from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.security import (
    IMAGE_EXTENSIONS,
    PDF_EXTENSIONS,
    read_validated_upload,
    safe_stem,
)
from app.processors.pdf.compress_pdf import compress_pdf
from app.processors.pdf.image_to_pdf import images_to_pdf
from app.processors.pdf.info_pdf import inspect_pdf_thumbnails
from app.processors.pdf.merge_pdf import merge_pdfs
from app.processors.pdf.pages_pdf import add_page_numbers, extract_or_delete_pages
from app.processors.pdf.pdf_to_images import pdf_to_images
from app.processors.pdf.pdf_to_word import pdf_to_word
from app.processors.pdf.reorder_pdf import reorder_pdf
from app.processors.pdf.rotate_pdf import rotate_pdf
from app.processors.pdf.security_pdf import protect_pdf, unlock_pdf
from app.processors.pdf.split_pdf import split_pdf
from app.processors.pdf.watermark_pdf import watermark_pdf
from app.schemas.common import ProcessResult
from app.services.artifact_service import compute_reduction, store_artifact
from app.services.history_service import record_history

router = APIRouter(prefix="/api/pdf", tags=["pdf"])


def _build_result(
    *,
    content: bytes,
    out_filename: str,
    mime_type: str,
    orig_filename: str,
    orig_size: int,
    tool_slug: str,
    tool_name: str,
    engine: str,
    notes: list[str] | None = None,
    meta: dict[str, object] | None = None,
) -> ProcessResult:
    artifact = store_artifact(content, out_filename, mime_type)
    reduction = compute_reduction(orig_size, len(content))
    job_id = record_history(
        original_filename=orig_filename,
        tool_slug=tool_slug,
        tool_name=tool_name,
        category="pdf",
        status="completed",
        input_size_bytes=orig_size,
        output_size_bytes=len(content),
        reduction_percent=reduction,
        output_filename=artifact.filename,
        engine=engine,
    )
    return ProcessResult(
        job_id=job_id,
        artifact_id=artifact.artifact_id,
        download_url=f"/api/files/{artifact.artifact_id}/download",
        filename=artifact.filename,
        mime_type=mime_type,
        original_filename=orig_filename,
        original_size_bytes=orig_size,
        output_size_bytes=len(content),
        reduction_percent=reduction,
        engine=engine,
        notes=notes or [],
        meta=meta or {},
    )


@router.post("/inspect")
async def pdf_inspect(file: UploadFile = File(...), max_pages: int = Form(40)) -> dict[str, object]:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    return await run_in_threadpool(inspect_pdf_thumbnails, data, name, max(1, min(max_pages, 60)), 260)


@router.post("/image-to-pdf", response_model=ProcessResult)
async def api_image_to_pdf(
    files: list[UploadFile] = File(...),
    page_size: str = Form("a4"),
    orientation: str = Form("auto"),
    margin_pt: float = Form(24.0),
) -> ProcessResult:
    settings = get_settings()
    if not files:
        raise HTTPException(status_code=400, detail="Please upload at least one image.")
    if len(files) > settings.filenest_max_batch_files:
        raise HTTPException(status_code=400, detail=f"Maximum {settings.filenest_max_batch_files} images per PDF conversion.")

    loaded: list[tuple[bytes, str]] = []
    total_size = 0
    for f in files:
        data, name, _ = await read_validated_upload(f, IMAGE_EXTENSIONS)
        loaded.append((data, name))
        total_size += len(data)

    out_bytes, meta = await run_in_threadpool(
        lambda: images_to_pdf(loaded, page_size=page_size, orientation=orientation, margin_pt=margin_pt)
    )
    first_stem = safe_stem(loaded[0][1], "images")
    out_name = f"{first_stem}_converted.pdf" if len(loaded) == 1 else f"{first_stem}_and_{len(loaded) - 1}_more.pdf"
    display_orig = loaded[0][1] if len(loaded) == 1 else f"{len(loaded)} images"
    return _build_result(
        content=out_bytes,
        out_filename=out_name,
        mime_type="application/pdf",
        orig_filename=display_orig,
        orig_size=total_size,
        tool_slug="image-to-pdf",
        tool_name="Image to PDF",
        engine="pillow+reportlab",
        meta=meta,
    )


@router.post("/to-images", response_model=ProcessResult)
async def api_pdf_to_images(
    file: UploadFile = File(...),
    image_format: str = Form("png"),
    dpi: int = Form(150),
    pages: str = Form("all"),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, out_name, mime, meta = await run_in_threadpool(
        lambda: pdf_to_images(data, name, image_format=image_format, dpi=dpi, pages_spec=pages)
    )
    return _build_result(
        content=out_bytes,
        out_filename=out_name,
        mime_type=mime,
        orig_filename=name,
        orig_size=len(data),
        tool_slug="pdf-to-images",
        tool_name="PDF to Images",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/merge", response_model=ProcessResult)
async def api_merge_pdf(files: list[UploadFile] = File(...)) -> ProcessResult:
    settings = get_settings()
    if len(files) < 2:
        raise HTTPException(status_code=400, detail="Please upload at least 2 PDF files to merge.")
    if len(files) > settings.filenest_max_batch_files:
        raise HTTPException(status_code=400, detail=f"Maximum {settings.filenest_max_batch_files} PDFs can be merged at once.")

    loaded: list[tuple[bytes, str]] = []
    total_size = 0
    for f in files:
        data, name, _ = await read_validated_upload(f, PDF_EXTENSIONS)
        loaded.append((data, name))
        total_size += len(data)

    out_bytes, meta = await run_in_threadpool(merge_pdfs, loaded)
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(loaded[0][1], 'merged')}_merged.pdf",
        mime_type="application/pdf",
        orig_filename=f"{len(loaded)} PDFs ({loaded[0][1]}...)",
        orig_size=total_size,
        tool_slug="merge-pdf",
        tool_name="Merge PDF",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/split", response_model=ProcessResult)
async def api_split_pdf(
    file: UploadFile = File(...),
    mode: str = Form("all"),
    ranges: str = Form(""),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, out_name, mime, meta = await run_in_threadpool(
        lambda: split_pdf(data, name, mode=mode, ranges_spec=ranges)
    )
    return _build_result(
        content=out_bytes,
        out_filename=out_name,
        mime_type=mime,
        orig_filename=name,
        orig_size=len(data),
        tool_slug="split-pdf",
        tool_name="Split PDF",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/compress", response_model=ProcessResult)
async def api_compress_pdf(
    file: UploadFile = File(...),
    level: str = Form("medium"),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta, notes = await run_in_threadpool(lambda: compress_pdf(data, name, level=level))
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_compressed.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="compress-pdf",
        tool_name="Compress PDF",
        engine="pymupdf+pillow",
        notes=notes,
        meta=meta,
    )


@router.post("/rotate", response_model=ProcessResult)
async def api_rotate_pdf(
    file: UploadFile = File(...),
    rotations_json: str = Form(""),
    global_angle: int = Form(0),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(
        lambda: rotate_pdf(data, name, rotations_json=rotations_json, global_angle=global_angle)
    )
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_rotated.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="rotate-pdf",
        tool_name="Rotate PDF",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/reorder", response_model=ProcessResult)
async def api_reorder_pdf(
    file: UploadFile = File(...),
    order_json: str = Form(...),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(reorder_pdf, data, name, order_json)
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_reordered.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="reorder-pdf",
        tool_name="Reorder PDF Pages",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/to-word", response_model=ProcessResult)
async def api_pdf_to_word(file: UploadFile = File(...)) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta, notes = await run_in_threadpool(pdf_to_word, data, name)
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}.docx",
        mime_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="pdf-to-word",
        tool_name="PDF to Word",
        engine="pymupdf+python-docx",
        notes=notes,
        meta=meta,
    )


@router.post("/watermark", response_model=ProcessResult)
async def api_watermark_pdf(
    file: UploadFile = File(...),
    text: str = Form(...),
    opacity: float = Form(0.28),
    font_size: int = Form(44),
    position: str = Form("center"),
    rotation: float = Form(45.0),
    color_hex: str = Form("#4f46e5"),
    pages: str = Form("all"),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(
        lambda: watermark_pdf(
            data,
            name,
            text=text,
            opacity=opacity,
            font_size=font_size,
            position=position,
            rotation=rotation,
            color_hex=color_hex,
            pages_spec=pages,
        )
    )
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_watermarked.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="watermark-pdf",
        tool_name="Add Watermark",
        engine="pymupdf+reportlab",
        meta=meta,
    )


@router.post("/protect", response_model=ProcessResult)
async def api_protect_pdf(
    file: UploadFile = File(...),
    password: str = Form(...),
    owner_password: str = Form(""),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(
        lambda: protect_pdf(data, name, user_password=password, owner_password=owner_password)
    )
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_protected.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="protect-pdf",
        tool_name="Protect PDF",
        engine="pymupdf-aes256",
        meta=meta,
    )


@router.post("/unlock", response_model=ProcessResult)
async def api_unlock_pdf(
    file: UploadFile = File(...),
    password: str = Form(""),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(lambda: unlock_pdf(data, name, password=password))
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_unlocked.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="unlock-pdf",
        tool_name="Unlock PDF",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/page-numbers", response_model=ProcessResult)
async def api_page_numbers(
    file: UploadFile = File(...),
    position: str = Form("bottom-center"),
    fmt: str = Form("n_of_total"),
    font_size: int = Form(10),
    start_number: int = Form(1),
    margin_pt: float = Form(28.0),
    color_hex: str = Form("#475569"),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(
        lambda: add_page_numbers(
            data,
            name,
            position=position,
            fmt=fmt,
            font_size=font_size,
            start_number=start_number,
            margin_pt=margin_pt,
            color_hex=color_hex,
        )
    )
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_numbered.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="page-numbers",
        tool_name="Add Page Numbers",
        engine="pymupdf+reportlab",
        meta=meta,
    )


@router.post("/extract-pages", response_model=ProcessResult)
async def api_extract_pages(
    file: UploadFile = File(...),
    pages: str = Form(...),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(
        lambda: extract_or_delete_pages(data, name, pages_spec=pages, mode="extract")
    )
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_extracted.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="extract-pages",
        tool_name="Extract PDF Pages",
        engine="pymupdf",
        meta=meta,
    )


@router.post("/delete-pages", response_model=ProcessResult)
async def api_delete_pages(
    file: UploadFile = File(...),
    pages: str = Form(...),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    out_bytes, meta = await run_in_threadpool(
        lambda: extract_or_delete_pages(data, name, pages_spec=pages, mode="delete")
    )
    return _build_result(
        content=out_bytes,
        out_filename=f"{safe_stem(name, 'document')}_trimmed.pdf",
        mime_type="application/pdf",
        orig_filename=name,
        orig_size=len(data),
        tool_slug="delete-pages",
        tool_name="Delete PDF Pages",
        engine="pymupdf",
        meta=meta,
    )
