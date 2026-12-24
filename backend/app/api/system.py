from __future__ import annotations

from fastapi import APIRouter, Query
from fastapi.responses import FileResponse

from app.core.config import get_settings
from app.schemas.common import (
    CapabilitiesResponse,
    ClientHistoryPayload,
    DashboardSummary,
    HistoryEntry,
)
from app.services.artifact_service import get_artifact, get_storage_stats
from app.services.history_service import (
    clear_history,
    get_dashboard_summary,
    list_history,
    record_history,
)

router = APIRouter(prefix="/api", tags=["system"])


@router.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok", "service": "filenest-api"}


@router.get("/capabilities", response_model=CapabilitiesResponse)
def get_capabilities() -> CapabilitiesResponse:
    settings = get_settings()
    lo_path = settings.detect_libreoffice()
    ai_info = settings.resolve_ai_provider()
    temp_bytes, active_count = get_storage_stats()

    office_note = (
        "LibreOffice headless detected — Office documents convert with high-fidelity layout preservation."
        if lo_path
        else (
            "LibreOffice is not installed on this server. FileNest uses built-in Python renderers "
            "(python-docx / python-pptx / openpyxl + ReportLab) so conversions work out of the box; "
            "install LibreOffice for exact Office pagination, themes, and charts."
        )
    )

    return CapabilitiesResponse(
        max_file_size_mb=settings.filenest_max_file_size_mb,
        max_batch_files=settings.filenest_max_batch_files,
        artifact_ttl_minutes=settings.filenest_artifact_ttl_minutes,
        libreoffice_available=bool(lo_path),
        libreoffice_path=lo_path,
        office_engine_note=office_note,
        ai_configured=bool(ai_info["configured"]),
        ai_provider=str(ai_info["provider"]),
        ai_model=str(ai_info["model"]),
        supported_ai_providers=["openai", "gemini", "anthropic"],
        planned_features=[
            {
                "slug": "ai-background-removal",
                "name": "AI Background Removal",
                "status": "requires_engine",
                "requirement": "Install rembg/ONNX model or configure a background-removal API key.",
            },
            {
                "slug": "ai-image-upscaler",
                "name": "AI Image Upscaler",
                "status": "requires_engine",
                "requirement": "Configure Real-ESRGAN / GPU worker or external upscaling API.",
            },
        ],
        temp_storage_bytes=temp_bytes,
        active_artifacts=active_count,
    )


@router.get("/dashboard", response_model=DashboardSummary)
def dashboard_summary() -> DashboardSummary:
    return get_dashboard_summary()


@router.get("/history", response_model=list[HistoryEntry])
def history_list(limit: int = Query(default=50, ge=1, le=200)) -> list[HistoryEntry]:
    return list_history(limit=limit)


@router.post("/history/client", response_model=dict[str, str])
def record_client_operation(payload: ClientHistoryPayload) -> dict[str, str]:
    job_id = record_history(
        original_filename=payload.original_filename,
        tool_slug=payload.tool_slug,
        tool_name=payload.tool_name,
        category=payload.category,
        status=payload.status,
        input_size_bytes=payload.input_size_bytes,
        output_size_bytes=payload.output_size_bytes,
        reduction_percent=payload.reduction_percent,
        output_filename=payload.output_filename,
        engine=payload.engine,
        error_message=payload.error_message,
    )
    return {"job_id": job_id}


@router.delete("/history")
def delete_all_history() -> dict[str, int]:
    deleted = clear_history()
    return {"deleted": deleted}


@router.get("/files/{artifact_id}/download")
def download_artifact(artifact_id: str) -> FileResponse:
    artifact = get_artifact(artifact_id)
    return FileResponse(
        path=str(artifact.path),
        media_type=artifact.mime_type,
        filename=artifact.filename,
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )


@router.get("/files/{artifact_id}/preview")
def preview_artifact(artifact_id: str) -> FileResponse:
    artifact = get_artifact(artifact_id)
    return FileResponse(
        path=str(artifact.path),
        media_type=artifact.mime_type,
        headers={
            "Content-Disposition": f'inline; filename="{artifact.filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
        },
    )
