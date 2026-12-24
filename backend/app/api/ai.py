from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.concurrency import run_in_threadpool

from app.core.config import get_settings
from app.core.security import (
    DOCX_EXTENSIONS,
    MARKDOWN_EXTENSIONS,
    PDF_EXTENSIONS,
    TEXT_EXTENSIONS,
    read_validated_upload,
)
from app.processors.ai.llm_client import AINotConfiguredError, AIProviderError
from app.processors.ai.workflows import (
    chat_with_document,
    extract_topics,
    index_document_for_chat,
    inspect_document_text,
    optimize_context,
    summarize_document,
)
from app.schemas.common import DocumentChatRequest
from app.services.history_service import record_history

router = APIRouter(prefix="/api/ai", tags=["ai"])

AI_ALLOWED_EXTENSIONS = PDF_EXTENSIONS | DOCX_EXTENSIONS | TEXT_EXTENSIONS | MARKDOWN_EXTENSIONS


def _handle_ai_error(exc: Exception) -> HTTPException:
    if isinstance(exc, AINotConfiguredError):
        return HTTPException(
            status_code=503,
            detail={
                "code": "ai_not_configured",
                "message": str(exc),
                "env_vars": ["OPENAI_API_KEY", "GEMINI_API_KEY", "ANTHROPIC_API_KEY"],
            },
        )
    if isinstance(exc, AIProviderError):
        return HTTPException(status_code=502, detail=str(exc))
    return HTTPException(status_code=500, detail=f"AI processing failed: {exc}")


@router.get("/status")
def ai_status() -> dict[str, object]:
    info = get_settings().resolve_ai_provider()
    return {
        "configured": bool(info["configured"]),
        "provider": str(info["provider"]),
        "model": str(info["model"]),
        "supported_providers": [
            {"id": "openai", "env_key": "OPENAI_API_KEY", "extra": "OPENAI_BASE_URL, OPENAI_MODEL"},
            {"id": "gemini", "env_key": "GEMINI_API_KEY", "extra": "GEMINI_MODEL"},
            {"id": "anthropic", "env_key": "ANTHROPIC_API_KEY", "extra": "ANTHROPIC_MODEL"},
        ],
    }


@router.post("/inspect")
async def api_ai_inspect(file: UploadFile = File(...)) -> dict[str, object]:
    """Local text & estimated token inspection (works even without an LLM API key)."""
    data, name, ext = await read_validated_upload(file, AI_ALLOWED_EXTENSIONS)
    return await run_in_threadpool(inspect_document_text, data, name, ext)


@router.post("/summarize")
async def api_ai_summarize(
    file: UploadFile = File(...),
    detail_level: str = Form("balanced"),
) -> dict[str, object]:
    data, name, ext = await read_validated_upload(file, AI_ALLOWED_EXTENSIONS)
    try:
        result = await summarize_document(data, name, ext, detail_level=detail_level)
    except (AINotConfiguredError, AIProviderError) as exc:
        raise _handle_ai_error(exc) from exc

    record_history(
        original_filename=name,
        tool_slug="ai-summarizer",
        tool_name="AI PDF Summarizer",
        category="ai",
        status="completed",
        input_size_bytes=len(data),
        engine=f"{result['provider']}:{result['model']}",
    )
    return result


@router.post("/chat/index")
async def api_ai_chat_index(file: UploadFile = File(...)) -> dict[str, object]:
    data, name, ext = await read_validated_upload(file, AI_ALLOWED_EXTENSIONS)
    return await run_in_threadpool(index_document_for_chat, data, name, ext)


@router.post("/chat/ask")
async def api_ai_chat_ask(payload: DocumentChatRequest) -> dict[str, object]:
    try:
        result = await chat_with_document(
            payload.doc_id,
            payload.question,
            [{"role": m.role, "content": m.content} for m in payload.history],
        )
    except (AINotConfiguredError, AIProviderError) as exc:
        raise _handle_ai_error(exc) from exc

    record_history(
        original_filename=str(result["filename"]),
        tool_slug="document-chat",
        tool_name="Document Chat",
        category="ai",
        status="completed",
        input_size_bytes=len(payload.question.encode("utf-8")),
        engine=f"{result['provider']}:{result['model']}",
    )
    return result


@router.post("/topics")
async def api_ai_topics(file: UploadFile = File(...)) -> dict[str, object]:
    data, name, ext = await read_validated_upload(file, AI_ALLOWED_EXTENSIONS)
    try:
        result = await extract_topics(data, name, ext)
    except (AINotConfiguredError, AIProviderError) as exc:
        raise _handle_ai_error(exc) from exc

    record_history(
        original_filename=name,
        tool_slug="topic-extractor",
        tool_name="Topic Extractor",
        category="ai",
        status="completed",
        input_size_bytes=len(data),
        engine=f"{result['provider']}:{result['model']}",
    )
    return result


@router.post("/optimize-context")
async def api_ai_optimize_context(
    file: UploadFile = File(...),
    target_mode: str = Form("balanced"),
) -> dict[str, object]:
    data, name, ext = await read_validated_upload(file, AI_ALLOWED_EXTENSIONS)
    try:
        result = await optimize_context(data, name, ext, target_mode=target_mode)
    except (AINotConfiguredError, AIProviderError) as exc:
        raise _handle_ai_error(exc) from exc

    record_history(
        original_filename=name,
        tool_slug="context-optimizer",
        tool_name="AI Context Optimizer",
        category="ai",
        status="completed",
        input_size_bytes=int(result["original_char_count"]),
        output_size_bytes=int(result["optimized_char_count"]),
        reduction_percent=float(result["token_reduction_percent"]),
        engine=f"{result['provider']}:{result['model']}",
    )
    return result
