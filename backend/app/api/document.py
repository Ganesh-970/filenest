from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.security import (
    DOCX_EXTENSIONS,
    MARKDOWN_EXTENSIONS,
    PDF_EXTENSIONS,
    PPTX_EXTENSIONS,
    TEXT_EXTENSIONS,
    XLSX_EXTENSIONS,
    read_validated_upload,
    safe_stem,
)
from app.processors.document.excel_to_pdf import excel_to_pdf
from app.processors.document.markdown_to_pdf import markdown_to_pdf
from app.processors.document.pdf_to_txt import pdf_to_txt
from app.processors.document.ppt_to_pdf import ppt_to_pdf
from app.processors.document.txt_to_pdf import txt_to_pdf
from app.processors.document.word_to_pdf import word_to_pdf
from app.schemas.common import ProcessResult, TextResult
from app.services.artifact_service import compute_reduction, store_artifact
from app.services.history_service import record_history

router = APIRouter(prefix="/api/document", tags=["document"])


def _store_pdf_result(
    *,
    pdf_bytes: bytes,
    orig_name: str,
    orig_size: int,
    tool_slug: str,
    tool_name: str,
    engine: str,
    notes: list[str] | None = None,
    meta: dict[str, object] | None = None,
) -> ProcessResult:
    out_name = f"{safe_stem(orig_name, 'document')}.pdf"
    artifact = store_artifact(pdf_bytes, out_name, "application/pdf")
    reduction = compute_reduction(orig_size, len(pdf_bytes))
    job_id = record_history(
        original_filename=orig_name,
        tool_slug=tool_slug,
        tool_name=tool_name,
        category="document",
        status="completed",
        input_size_bytes=orig_size,
        output_size_bytes=len(pdf_bytes),
        reduction_percent=reduction,
        output_filename=artifact.filename,
        engine=engine,
    )
    return ProcessResult(
        job_id=job_id,
        artifact_id=artifact.artifact_id,
        download_url=f"/api/files/{artifact.artifact_id}/download",
        filename=artifact.filename,
        mime_type="application/pdf",
        original_filename=orig_name,
        original_size_bytes=orig_size,
        output_size_bytes=len(pdf_bytes),
        reduction_percent=reduction,
        engine=engine,
        notes=notes or [],
        meta=meta or {},
    )


@router.post("/word-to-pdf", response_model=ProcessResult)
async def api_word_to_pdf(file: UploadFile = File(...)) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, DOCX_EXTENSIONS)
    try:
        pdf_bytes, engine, meta, notes = await run_in_threadpool(word_to_pdf, data, name)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _store_pdf_result(
        pdf_bytes=pdf_bytes,
        orig_name=name,
        orig_size=len(data),
        tool_slug="word-to-pdf",
        tool_name="Word to PDF",
        engine=engine,
        notes=notes,
        meta=meta,
    )


@router.post("/ppt-to-pdf", response_model=ProcessResult)
async def api_ppt_to_pdf(file: UploadFile = File(...)) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, PPTX_EXTENSIONS)
    try:
        pdf_bytes, engine, meta, notes = await run_in_threadpool(ppt_to_pdf, data, name)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _store_pdf_result(
        pdf_bytes=pdf_bytes,
        orig_name=name,
        orig_size=len(data),
        tool_slug="ppt-to-pdf",
        tool_name="PPT to PDF",
        engine=engine,
        notes=notes,
        meta=meta,
    )


@router.post("/excel-to-pdf", response_model=ProcessResult)
async def api_excel_to_pdf(file: UploadFile = File(...)) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, XLSX_EXTENSIONS)
    try:
        pdf_bytes, engine, meta, notes = await run_in_threadpool(excel_to_pdf, data, name)
    except RuntimeError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    return _store_pdf_result(
        pdf_bytes=pdf_bytes,
        orig_name=name,
        orig_size=len(data),
        tool_slug="excel-to-pdf",
        tool_name="Excel to PDF",
        engine=engine,
        notes=notes,
        meta=meta,
    )


@router.post("/pdf-to-txt", response_model=TextResult)
async def api_pdf_to_txt(
    file: UploadFile = File(...),
    include_page_markers: bool = Form(True),
) -> TextResult:
    data, name, _ = await read_validated_upload(file, PDF_EXTENSIONS)
    text, meta = await run_in_threadpool(
        lambda: pdf_to_txt(data, name, include_page_markers=include_page_markers)
    )
    txt_bytes = text.encode("utf-8")
    out_name = f"{safe_stem(name, 'document')}.txt"
    artifact = store_artifact(txt_bytes, out_name, "text/plain; charset=utf-8")
    job_id = record_history(
        original_filename=name,
        tool_slug="pdf-to-txt",
        tool_name="PDF to TXT",
        category="document",
        status="completed",
        input_size_bytes=len(data),
        output_size_bytes=len(txt_bytes),
        reduction_percent=compute_reduction(len(data), len(txt_bytes)),
        output_filename=artifact.filename,
        engine="pymupdf",
    )
    notes = []
    if int(meta.get("char_count", 0)) == 0:
        notes.append("No selectable text was found. This PDF may be scanned images (OCR is not enabled).")
    return TextResult(
        job_id=job_id,
        artifact_id=artifact.artifact_id,
        download_url=f"/api/files/{artifact.artifact_id}/download",
        filename=artifact.filename,
        original_filename=name,
        original_size_bytes=len(data),
        output_size_bytes=len(txt_bytes),
        text=text,
        char_count=int(meta["char_count"]),
        word_count=int(meta["word_count"]),
        page_count=int(meta["page_count"]),
        notes=notes,
    )


@router.post("/txt-to-pdf", response_model=ProcessResult)
async def api_txt_to_pdf(
    file: UploadFile | None = File(None),
    text: str = Form(""),
    font_size: int = Form(11),
    page_size: str = Form("a4"),
    orientation: str = Form("portrait"),
    monospace: bool = Form(False),
) -> ProcessResult:
    if file is not None and file.filename:
        data, name, _ = await read_validated_upload(file, TEXT_EXTENSIONS | MARKDOWN_EXTENSIONS)
        content = data.decode("utf-8", errors="replace")
        orig_size = len(data)
    else:
        content = text
        name = "notes.txt"
        orig_size = len(content.encode("utf-8"))

    pdf_bytes, meta = await run_in_threadpool(
        lambda: txt_to_pdf(
            content,
            title=name,
            font_size=font_size,
            page_size=page_size,
            orientation=orientation,
            monospace=monospace,
        )
    )
    return _store_pdf_result(
        pdf_bytes=pdf_bytes,
        orig_name=name,
        orig_size=orig_size,
        tool_slug="txt-to-pdf",
        tool_name="TXT to PDF",
        engine="reportlab",
        meta=meta,
    )


@router.post("/markdown-to-pdf", response_model=ProcessResult)
async def api_markdown_to_pdf(
    file: UploadFile | None = File(None),
    markdown: str = Form(""),
    page_size: str = Form("a4"),
) -> ProcessResult:
    if file is not None and file.filename:
        data, name, _ = await read_validated_upload(file, MARKDOWN_EXTENSIONS | TEXT_EXTENSIONS)
        content = data.decode("utf-8", errors="replace")
        orig_size = len(data)
    else:
        content = markdown
        name = "document.md"
        orig_size = len(content.encode("utf-8"))

    pdf_bytes, meta = await run_in_threadpool(
        lambda: markdown_to_pdf(content, title=name, page_size=page_size)
    )
    return _store_pdf_result(
        pdf_bytes=pdf_bytes,
        orig_name=name,
        orig_size=orig_size,
        tool_slug="markdown-to-pdf",
        tool_name="Markdown to PDF",
        engine="reportlab",
        meta=meta,
    )
