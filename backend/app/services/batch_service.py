from __future__ import annotations

import uuid
import zipfile
from io import BytesIO

from fastapi import HTTPException

from app.core.security import safe_stem
from app.processors.document.excel_to_pdf import excel_to_pdf
from app.processors.document.markdown_to_pdf import markdown_to_pdf
from app.processors.document.pdf_to_txt import pdf_to_txt
from app.processors.document.ppt_to_pdf import ppt_to_pdf
from app.processors.document.txt_to_pdf import txt_to_pdf
from app.processors.document.word_to_pdf import word_to_pdf
from app.processors.image.image_ops import compress_image, convert_image, resize_image
from app.processors.pdf.compress_pdf import compress_pdf
from app.processors.pdf.rotate_pdf import rotate_pdf
from app.processors.pdf.watermark_pdf import watermark_pdf
from app.schemas.common import BatchItemResult, BatchResult
from app.services.artifact_service import compute_reduction, store_artifact
from app.services.history_service import record_history


def run_batch_operation(
    files: list[tuple[bytes, str, str]],
    operation: str,
    params: dict[str, object],
) -> BatchResult:
    """Apply a single compatible operation to multiple files and bundle succeeded outputs in a ZIP."""
    batch_id = uuid.uuid4().hex
    op = operation.strip().lower()
    items: list[BatchItemResult] = []
    zip_entries: list[tuple[str, bytes]] = []
    used_names: dict[str, int] = {}

    def unique_name(name: str) -> str:
        if name not in used_names:
            used_names[name] = 1
            return name
        used_names[name] += 1
        stem = safe_stem(name)
        dot = name.rfind(".")
        ext = name[dot:] if dot != -1 else ""
        return f"{stem}_{used_names[name]}{ext}"

    for raw_bytes, filename, ext in files:
        stem = safe_stem(filename, "file")
        engine = ""
        try:
            if op == "image-compress":
                if ext not in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff", ".tif", ".gif"}:
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a supported image.")
                out_bytes, mime, out_ext, _, _ = compress_image(
                    raw_bytes,
                    filename,
                    quality=int(params.get("quality", 75)),
                    output_format=str(params.get("format", "original")),
                )
                out_name = f"{stem}_compressed{out_ext}"
                engine = "pillow"
                cat = "image"
                tname = "Batch Image Compress"
            elif op == "image-convert":
                if ext not in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff", ".tif", ".gif"}:
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a supported image.")
                target = str(params.get("target_format", "webp"))
                out_bytes, mime, out_ext, _ = convert_image(
                    raw_bytes,
                    filename,
                    target_format=target,
                    quality=int(params.get("quality", 88)),
                )
                out_name = f"{stem}{out_ext}"
                engine = "pillow"
                cat = "image"
                tname = "Batch Image Convert"
            elif op == "image-resize":
                if ext not in {".jpg", ".jpeg", ".png", ".webp", ".bmp", ".tiff", ".tif", ".gif"}:
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a supported image.")
                w = int(params["width"]) if params.get("width") else None
                h = int(params["height"]) if params.get("height") else None
                out_bytes, mime, out_ext, _ = resize_image(
                    raw_bytes,
                    filename,
                    width=w,
                    height=h,
                    maintain_aspect=bool(params.get("maintain_aspect", True)),
                )
                out_name = f"{stem}_resized{out_ext}"
                engine = "pillow"
                cat = "image"
                tname = "Batch Image Resize"
            elif op == "pdf-compress":
                if ext != ".pdf":
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a PDF.")
                out_bytes, _, _ = compress_pdf(raw_bytes, filename, level=str(params.get("level", "medium")))
                mime = "application/pdf"
                out_name = f"{stem}_compressed.pdf"
                engine = "pymupdf"
                cat = "pdf"
                tname = "Batch PDF Compress"
            elif op == "pdf-rotate":
                if ext != ".pdf":
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a PDF.")
                out_bytes, _ = rotate_pdf(raw_bytes, filename, global_angle=int(params.get("angle", 90)))
                mime = "application/pdf"
                out_name = f"{stem}_rotated.pdf"
                engine = "pymupdf"
                cat = "pdf"
                tname = "Batch PDF Rotate"
            elif op == "pdf-watermark":
                if ext != ".pdf":
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a PDF.")
                out_bytes, _ = watermark_pdf(
                    raw_bytes,
                    filename,
                    text=str(params.get("watermark_text", "CONFIDENTIAL")),
                    opacity=float(params.get("opacity", 0.25)),
                    font_size=int(params.get("font_size", 42)),
                    position=str(params.get("position", "center")),
                )
                mime = "application/pdf"
                out_name = f"{stem}_watermarked.pdf"
                engine = "pymupdf+reportlab"
                cat = "pdf"
                tname = "Batch PDF Watermark"
            elif op == "pdf-to-txt":
                if ext != ".pdf":
                    raise HTTPException(status_code=400, detail=f"'{filename}' is not a PDF.")
                txt, _ = pdf_to_txt(raw_bytes, filename, include_page_markers=True)
                out_bytes = txt.encode("utf-8")
                mime = "text/plain; charset=utf-8"
                out_name = f"{stem}.txt"
                engine = "pymupdf"
                cat = "document"
                tname = "Batch PDF to TXT"
            elif op == "office-to-pdf":
                if ext == ".docx":
                    out_bytes, engine, _, _ = word_to_pdf(raw_bytes, filename)
                elif ext == ".pptx":
                    out_bytes, engine, _, _ = ppt_to_pdf(raw_bytes, filename)
                elif ext == ".xlsx":
                    out_bytes, engine, _, _ = excel_to_pdf(raw_bytes, filename)
                elif ext == ".txt":
                    out_bytes, _ = txt_to_pdf(raw_bytes.decode("utf-8", errors="replace"), title=filename)
                    engine = "reportlab"
                elif ext in {".md", ".markdown"}:
                    out_bytes, _ = markdown_to_pdf(raw_bytes.decode("utf-8", errors="replace"), title=filename)
                    engine = "reportlab"
                else:
                    raise HTTPException(
                        status_code=400,
                        detail=f"'{filename}' ({ext}) is not a supported document format for Office-to-PDF.",
                    )
                mime = "application/pdf"
                out_name = f"{stem}.pdf"
                cat = "document"
                tname = "Batch Document to PDF"
            else:
                raise HTTPException(status_code=400, detail=f"Unknown batch operation '{op}'.")

            artifact = store_artifact(out_bytes, out_name, mime)
            reduction = compute_reduction(len(raw_bytes), len(out_bytes))
            record_history(
                original_filename=filename,
                tool_slug=f"batch-{op}",
                tool_name=tname,
                category=cat,
                status="completed",
                input_size_bytes=len(raw_bytes),
                output_size_bytes=len(out_bytes),
                reduction_percent=reduction,
                output_filename=artifact.filename,
                engine=engine,
            )
            zip_entries.append((unique_name(artifact.filename), out_bytes))
            items.append(
                BatchItemResult(
                    original_filename=filename,
                    status="completed",
                    artifact_id=artifact.artifact_id,
                    download_url=f"/api/files/{artifact.artifact_id}/download",
                    output_filename=artifact.filename,
                    original_size_bytes=len(raw_bytes),
                    output_size_bytes=len(out_bytes),
                    reduction_percent=reduction,
                    engine=engine,
                )
            )
        except HTTPException as exc:
            record_history(
                original_filename=filename,
                tool_slug=f"batch-{op}",
                tool_name=f"Batch {op}",
                category="batch",
                status="failed",
                input_size_bytes=len(raw_bytes),
                error_message=str(exc.detail),
            )
            items.append(
                BatchItemResult(
                    original_filename=filename,
                    status="failed",
                    original_size_bytes=len(raw_bytes),
                    error=str(exc.detail),
                )
            )
        except Exception as exc:
            record_history(
                original_filename=filename,
                tool_slug=f"batch-{op}",
                tool_name=f"Batch {op}",
                category="batch",
                status="failed",
                input_size_bytes=len(raw_bytes),
                error_message=str(exc),
            )
            items.append(
                BatchItemResult(
                    original_filename=filename,
                    status="failed",
                    original_size_bytes=len(raw_bytes),
                    error=f"Processing error: {exc}",
                )
            )

    zip_artifact = None
    if zip_entries:
        zbuf = BytesIO()
        with zipfile.ZipFile(zbuf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
            for zname, zdata in zip_entries:
                zf.writestr(zname, zdata)
        zip_artifact = store_artifact(zbuf.getvalue(), f"filenest_batch_{op}.zip", "application/zip")

    succeeded = sum(1 for item in items if item.status == "completed")
    return BatchResult(
        batch_id=batch_id,
        operation=op,
        total_files=len(items),
        succeeded=succeeded,
        failed=len(items) - succeeded,
        zip_artifact_id=zip_artifact.artifact_id if zip_artifact else None,
        zip_download_url=f"/api/files/{zip_artifact.artifact_id}/download" if zip_artifact else None,
        zip_filename=zip_artifact.filename if zip_artifact else None,
        items=items,
    )
