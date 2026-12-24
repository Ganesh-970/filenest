from __future__ import annotations

from pydantic import BaseModel, Field


class ProcessResult(BaseModel):
    """Standard response returned after a file-processing operation."""

    job_id: str
    artifact_id: str
    download_url: str
    filename: str
    mime_type: str
    original_filename: str
    original_size_bytes: int
    output_size_bytes: int
    reduction_percent: float = 0.0
    engine: str | None = None
    notes: list[str] = Field(default_factory=list)
    meta: dict[str, object] = Field(default_factory=dict)


class TextResult(BaseModel):
    """Response for text extraction operations."""

    job_id: str
    artifact_id: str
    download_url: str
    filename: str
    original_filename: str
    original_size_bytes: int
    output_size_bytes: int
    text: str
    char_count: int
    word_count: int
    page_count: int = 0
    notes: list[str] = Field(default_factory=list)


class HistoryEntry(BaseModel):
    id: str
    original_filename: str
    tool_slug: str
    tool_name: str
    category: str
    status: str
    input_size_bytes: int
    output_size_bytes: int | None = None
    reduction_percent: float | None = None
    output_filename: str | None = None
    engine: str | None = None
    error_message: str | None = None
    created_at: str


class ClientHistoryPayload(BaseModel):
    """Optional record sent when a user completes a browser-side Privacy Mode operation."""

    original_filename: str = Field(..., min_length=1, max_length=255)
    tool_slug: str = Field(..., min_length=1, max_length=80)
    tool_name: str = Field(..., min_length=1, max_length=120)
    category: str = Field(..., min_length=1, max_length=40)
    status: str = Field(default="completed", pattern="^(completed|failed)$")
    input_size_bytes: int = Field(..., ge=0)
    output_size_bytes: int | None = Field(default=None, ge=0)
    reduction_percent: float | None = None
    output_filename: str | None = Field(default=None, max_length=255)
    engine: str | None = Field(default="browser-canvas", max_length=80)
    error_message: str | None = Field(default=None, max_length=500)


class BatchItemResult(BaseModel):
    original_filename: str
    status: str  # completed | failed
    artifact_id: str | None = None
    download_url: str | None = None
    output_filename: str | None = None
    original_size_bytes: int = 0
    output_size_bytes: int | None = None
    reduction_percent: float | None = None
    engine: str | None = None
    error: str | None = None


class BatchResult(BaseModel):
    batch_id: str
    operation: str
    total_files: int
    succeeded: int
    failed: int
    zip_artifact_id: str | None = None
    zip_download_url: str | None = None
    zip_filename: str | None = None
    items: list[BatchItemResult] = Field(default_factory=list)


class CapabilitiesResponse(BaseModel):
    app_name: str = "FileNest"
    version: str = "1.0.0"
    max_file_size_mb: int
    max_batch_files: int
    artifact_ttl_minutes: int
    libreoffice_available: bool
    libreoffice_path: str | None = None
    office_engine_note: str
    ai_configured: bool
    ai_provider: str
    ai_model: str
    supported_ai_providers: list[str]
    planned_features: list[dict[str, str]]
    temp_storage_bytes: int
    active_artifacts: int


class DashboardSummary(BaseModel):
    total_processed: int
    succeeded_count: int
    failed_count: int
    total_input_bytes: int
    total_output_bytes: int
    total_bytes_saved: int
    temp_storage_bytes: int
    active_artifacts: int
    by_category: list[dict[str, object]]
    top_tools: list[dict[str, object]]
    recent_operations: list[HistoryEntry]
    daily_activity: list[dict[str, object]]


class ChatMessage(BaseModel):
    role: str = Field(..., pattern="^(user|assistant)$")
    content: str = Field(..., min_length=1, max_length=12000)


class DocumentChatRequest(BaseModel):
    doc_id: str = Field(..., min_length=8, max_length=80)
    question: str = Field(..., min_length=1, max_length=4000)
    history: list[ChatMessage] = Field(default_factory=list)
