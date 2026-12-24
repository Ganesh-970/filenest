from __future__ import annotations

from fastapi import APIRouter, File, Form, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.security import IMAGE_EXTENSIONS, read_validated_upload, safe_stem
from app.processors.image.image_ops import (
    compress_image,
    convert_image,
    crop_image,
    resize_image,
)
from app.schemas.common import ProcessResult
from app.services.artifact_service import compute_reduction, store_artifact
from app.services.history_service import record_history

router = APIRouter(prefix="/api/image", tags=["image"])


def _build_image_result(
    *,
    content: bytes,
    out_name: str,
    mime: str,
    orig_name: str,
    orig_size: int,
    tool_slug: str,
    tool_name: str,
    notes: list[str] | None = None,
    meta: dict[str, object] | None = None,
) -> ProcessResult:
    artifact = store_artifact(content, out_name, mime)
    reduction = compute_reduction(orig_size, len(content))
    job_id = record_history(
        original_filename=orig_name,
        tool_slug=tool_slug,
        tool_name=tool_name,
        category="image",
        status="completed",
        input_size_bytes=orig_size,
        output_size_bytes=len(content),
        reduction_percent=reduction,
        output_filename=artifact.filename,
        engine="pillow",
    )
    return ProcessResult(
        job_id=job_id,
        artifact_id=artifact.artifact_id,
        download_url=f"/api/files/{artifact.artifact_id}/download",
        filename=artifact.filename,
        mime_type=mime,
        original_filename=orig_name,
        original_size_bytes=orig_size,
        output_size_bytes=len(content),
        reduction_percent=reduction,
        engine="pillow",
        notes=notes or [],
        meta=meta or {},
    )


@router.post("/convert", response_model=ProcessResult)
async def api_convert_image(
    file: UploadFile = File(...),
    target_format: str = Form(...),
    quality: int = Form(90),
    background_color: str = Form("#ffffff"),
    tool_slug: str = Form("image-converter"),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, IMAGE_EXTENSIONS)
    out_bytes, mime, ext, meta = await run_in_threadpool(
        lambda: convert_image(
            data,
            name,
            target_format=target_format,
            quality=quality,
            background_color=background_color,
        )
    )
    names_map = {
        "jpg-to-png": "JPG to PNG",
        "png-to-jpg": "PNG to JPG",
        "webp-converter": "WEBP Converter",
        "image-converter": "Image Format Converter",
    }
    return _build_image_result(
        content=out_bytes,
        out_name=f"{safe_stem(name, 'image')}{ext}",
        mime=mime,
        orig_name=name,
        orig_size=len(data),
        tool_slug=tool_slug if tool_slug in names_map else "image-converter",
        tool_name=names_map.get(tool_slug, "Image Format Converter"),
        meta=meta,
    )


@router.post("/compress", response_model=ProcessResult)
async def api_compress_image(
    file: UploadFile = File(...),
    quality: int = Form(75),
    output_format: str = Form("original"),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, IMAGE_EXTENSIONS)
    out_bytes, mime, ext, meta, notes = await run_in_threadpool(
        lambda: compress_image(data, name, quality=quality, output_format=output_format)
    )
    return _build_image_result(
        content=out_bytes,
        out_name=f"{safe_stem(name, 'image')}_compressed{ext}",
        mime=mime,
        orig_name=name,
        orig_size=len(data),
        tool_slug="image-compressor",
        tool_name="Image Compressor",
        notes=notes,
        meta=meta,
    )


@router.post("/resize", response_model=ProcessResult)
async def api_resize_image(
    file: UploadFile = File(...),
    width: int | None = Form(None),
    height: int | None = Form(None),
    maintain_aspect: bool = Form(True),
    output_format: str = Form("original"),
    quality: int = Form(90),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, IMAGE_EXTENSIONS)
    out_bytes, mime, ext, meta = await run_in_threadpool(
        lambda: resize_image(
            data,
            name,
            width=width,
            height=height,
            maintain_aspect=maintain_aspect,
            output_format=output_format,
            quality=quality,
        )
    )
    return _build_image_result(
        content=out_bytes,
        out_name=f"{safe_stem(name, 'image')}_{meta['width']}x{meta['height']}{ext}",
        mime=mime,
        orig_name=name,
        orig_size=len(data),
        tool_slug="image-resizer",
        tool_name="Image Resizer",
        meta=meta,
    )


@router.post("/crop", response_model=ProcessResult)
async def api_crop_image(
    file: UploadFile = File(...),
    x: int = Form(...),
    y: int = Form(...),
    width: int = Form(...),
    height: int = Form(...),
    output_format: str = Form("original"),
    quality: int = Form(92),
) -> ProcessResult:
    data, name, _ = await read_validated_upload(file, IMAGE_EXTENSIONS)
    out_bytes, mime, ext, meta = await run_in_threadpool(
        lambda: crop_image(
            data,
            name,
            x=x,
            y=y,
            width=width,
            height=height,
            output_format=output_format,
            quality=quality,
        )
    )
    return _build_image_result(
        content=out_bytes,
        out_name=f"{safe_stem(name, 'image')}_cropped{ext}",
        mime=mime,
        orig_name=name,
        orig_size=len(data),
        tool_slug="image-cropper",
        tool_name="Image Cropper",
        meta=meta,
    )
