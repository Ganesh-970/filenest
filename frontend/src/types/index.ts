export type ToolCategory = 'pdf' | 'image' | 'document' | 'ai' | 'utilities' | 'batch';

export type ProcessingMode = 'browser' | 'server' | 'hybrid' | 'ai' | 'planned';

export interface ToolDefinition {
  slug: string;
  name: string;
  shortDescription: string;
  category: ToolCategory;
  categoryLabel: string;
  icon: string;
  acceptedExtensions: string[];
  acceptAttr: string;
  popular?: boolean;
  recentlyAdded?: boolean;
  mode: ProcessingMode;
  multiple?: boolean;
  badge?: string;
}

export interface ProcessResult {
  job_id: string;
  artifact_id: string;
  download_url: string;
  filename: string;
  mime_type: string;
  original_filename: string;
  original_size_bytes: number;
  output_size_bytes: number;
  reduction_percent: number;
  engine?: string | null;
  notes: string[];
  meta: Record<string, unknown>;
}

export interface TextResult {
  job_id: string;
  artifact_id: string;
  download_url: string;
  filename: string;
  original_filename: string;
  original_size_bytes: number;
  output_size_bytes: number;
  text: string;
  char_count: number;
  word_count: number;
  page_count: number;
  notes: string[];
}

export interface PdfPageInfo {
  page: number;
  width: number;
  height: number;
  rotation: number;
  thumbnail: string;
}

export interface PdfInspectResponse {
  filename: string;
  page_count: number;
  thumbnails_rendered: number;
  truncated: boolean;
  size_bytes: number;
  pages: PdfPageInfo[];
}

export interface HistoryEntry {
  id: string;
  original_filename: string;
  tool_slug: string;
  tool_name: string;
  category: string;
  status: string;
  input_size_bytes: number;
  output_size_bytes: number | null;
  reduction_percent: number | null;
  output_filename: string | null;
  engine: string | null;
  error_message: string | null;
  created_at: string;
}

export interface DashboardSummary {
  total_processed: number;
  succeeded_count: number;
  failed_count: number;
  total_input_bytes: number;
  total_output_bytes: number;
  total_bytes_saved: number;
  temp_storage_bytes: number;
  active_artifacts: number;
  by_category: Array<{ category: string; count: number }>;
  top_tools: Array<{
    tool_slug: string;
    tool_name: string;
    category: string;
    count: number;
    last_used: string;
  }>;
  recent_operations: HistoryEntry[];
  daily_activity: Array<{ day: string; count: number }>;
}

export interface CapabilitiesResponse {
  app_name: string;
  version: string;
  max_file_size_mb: number;
  max_batch_files: number;
  artifact_ttl_minutes: number;
  libreoffice_available: boolean;
  libreoffice_path: string | null;
  office_engine_note: string;
  ai_configured: boolean;
  ai_provider: string;
  ai_model: string;
  supported_ai_providers: string[];
  planned_features: Array<{
    slug: string;
    name: string;
    status: string;
    requirement: string;
  }>;
  temp_storage_bytes: number;
  active_artifacts: number;
}

export interface BatchItemResult {
  original_filename: string;
  status: 'completed' | 'failed';
  artifact_id?: string | null;
  download_url?: string | null;
  output_filename?: string | null;
  original_size_bytes: number;
  output_size_bytes?: number | null;
  reduction_percent?: number | null;
  engine?: string | null;
  error?: string | null;
}

export interface BatchResult {
  batch_id: string;
  operation: string;
  total_files: number;
  succeeded: number;
  failed: number;
  zip_artifact_id?: string | null;
  zip_download_url?: string | null;
  zip_filename?: string | null;
  items: BatchItemResult[];
}
