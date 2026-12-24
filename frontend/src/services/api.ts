import type {
  BatchResult,
  CapabilitiesResponse,
  DashboardSummary,
  HistoryEntry,
  PdfInspectResponse,
  ProcessResult,
  TextResult,
} from '../types';

export const API_BASE = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  status: number;
  code?: string;
  detail: unknown;

  constructor(message: string, status: number, detail?: unknown, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.detail = detail;
    this.code = code;
  }
}

export function resolveApiUrl(path: string): string {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path.startsWith('/') ? '' : '/'}${path}`;
}

function parseErrorPayload(raw: unknown, fallback: string): { message: string; code?: string } {
  if (typeof raw === 'string' && raw.trim()) return { message: raw };
  if (raw && typeof raw === 'object') {
    const detail = (raw as { detail?: unknown }).detail;
    if (typeof detail === 'string') return { message: detail };
    if (detail && typeof detail === 'object') {
      const obj = detail as { message?: string; code?: string };
      return { message: obj.message || fallback, code: obj.code };
    }
  }
  return { message: fallback };
}

export async function apiRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(resolveApiUrl(path), init);
  const contentType = res.headers.get('content-type') || '';
  const body = contentType.includes('application/json') ? await res.json() : await res.text();
  if (!res.ok) {
    const { message, code } = parseErrorPayload(body, `Request failed (${res.status})`);
    throw new ApiError(message, res.status, body, code);
  }
  return body as T;
}

/** Upload FormData via XMLHttpRequest to expose real upload progress events. */
export function uploadWithProgress<T>(
  path: string,
  formData: FormData,
  onProgress?: (percent: number) => void,
): Promise<T> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', resolveApiUrl(path), true);

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && onProgress) {
        const pct = Math.min(95, Math.round((ev.loaded / ev.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      const ct = xhr.getResponseHeader('content-type') || '';
      let parsed: unknown = xhr.responseText;
      if (ct.includes('application/json')) {
        try {
          parsed = JSON.parse(xhr.responseText);
        } catch {
          parsed = xhr.responseText;
        }
      }
      if (xhr.status >= 200 && xhr.status < 300) {
        if (onProgress) onProgress(100);
        resolve(parsed as T);
      } else {
        const { message, code } = parseErrorPayload(parsed, `Processing failed (${xhr.status})`);
        reject(new ApiError(message, xhr.status, parsed, code));
      }
    };

    xhr.onerror = () => {
      reject(new ApiError('Could not connect to the FileNest API server. Ensure the backend is running on port 8000.', 0));
    };

    xhr.ontimeout = () => {
      reject(new ApiError('The request timed out while processing your file.', 408));
    };

    xhr.timeout = 180000;
    xhr.send(formData);
  });
}

export function triggerDownload(url: string, filename?: string): void {
  const link = document.createElement('a');
  link.href = url.startsWith('blob:') ? url : resolveApiUrl(url);
  if (filename) link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export const api = {
  capabilities: () => apiRequest<CapabilitiesResponse>('/api/capabilities'),
  dashboard: () => apiRequest<DashboardSummary>('/api/dashboard'),
  history: (limit = 50) => apiRequest<HistoryEntry[]>(`/api/history?limit=${limit}`),
  clearHistory: () => apiRequest<{ deleted: number }>('/api/history', { method: 'DELETE' }),
  recordClientHistory: (payload: {
    original_filename: string;
    tool_slug: string;
    tool_name: string;
    category: string;
    input_size_bytes: number;
    output_size_bytes?: number;
    reduction_percent?: number;
    output_filename?: string;
    engine?: string;
  }) =>
    apiRequest<{ job_id: string }>('/api/history/client', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...payload, status: 'completed' }),
    }).catch(() => null),
  inspectPdf: (file: File, maxPages = 40) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('max_pages', String(maxPages));
    return uploadWithProgress<PdfInspectResponse>('/api/pdf/inspect', fd);
  },
  postProcess: (path: string, fd: FormData, onProgress?: (p: number) => void) =>
    uploadWithProgress<ProcessResult>(path, fd, onProgress),
  postText: (path: string, fd: FormData, onProgress?: (p: number) => void) =>
    uploadWithProgress<TextResult>(path, fd, onProgress),
  postBatch: (fd: FormData, onProgress?: (p: number) => void) =>
    uploadWithProgress<BatchResult>('/api/batch/process', fd, onProgress),
};
