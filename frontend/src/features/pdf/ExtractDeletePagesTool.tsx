import React, { useEffect, useState } from 'react';
import { Check, Loader2, Play, Trash2 } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { PdfInspectResponse, ProcessResult } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/format';

export const ExtractDeletePagesTool: React.FC<{ mode: 'extract' | 'delete' }> = ({ mode }) => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [inspect, setInspect] = useState<PdfInspectResponse | null>(null);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const loadFile = async (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    setSelected(new Set());
    setLoading(true);
    try {
      const info = await api.inspectPdf(f, 50);
      setInspect(info);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to read PDF pages.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) loadFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  const toggle = (p: number) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(p)) next.delete(p);
      else next.add(p);
      return next;
    });
  };

  const reset = () => {
    setFile(null);
    setInspect(null);
    setSelected(new Set());
    setResult(null);
    setError(null);
  };

  const handleRun = async () => {
    if (!file || selected.size === 0) return;
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('pages', Array.from(selected).sort((a, b) => a - b).join(','));
      const endpoint = mode === 'delete' ? '/api/pdf/delete-pages' : '/api/pdf/extract-pages';
      const res = await api.postProcess(endpoint, fd, setProgress);
      setResult(res);
      toast.success(
        mode === 'delete' ? 'Pages deleted' : 'Pages extracted',
        `Saved ${res.filename}`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} />;

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept=".pdf,application/pdf"
            acceptedExtensions={['.pdf']}
            onFiles={(fs) => loadFile(fs[0])}
            title={mode === 'delete' ? 'Upload a PDF to delete unwanted pages' : 'Upload a PDF to extract specific pages'}
            subtitle={
              mode === 'delete'
                ? 'Click thumbnails to mark pages for deletion, then save the trimmed PDF.'
                : 'Click thumbnails to pick the pages you want combined into one new PDF.'
            }
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-white/[0.08] dark:bg-carbon-950">
              <div>
                <p className="text-sm font-semibold text-zinc-950 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-zinc-500">
                  {formatBytes(file.size)}{inspect ? ` • ${selected.size} of ${inspect.page_count} selected` : ''}
                </p>
              </div>
              <button onClick={reset} className="btn-secondary !px-3 !py-1.5 text-xs">Change File</button>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-500">
                <Loader2 className="h-4 w-4 animate-spin" /> Loading thumbnails…
              </div>
            ) : inspect ? (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                {inspect.pages.map((p) => {
                  const isSel = selected.has(p.page);
                  return (
                    <button
                      key={p.page}
                      type="button"
                      onClick={() => toggle(p.page)}
                      className={cn(
                        'relative overflow-hidden rounded-xl border-2 p-1.5 text-left',
                        isSel
                          ? mode === 'delete'
                            ? 'border-rose-500 bg-rose-500/10'
                            : 'border-accent-500 bg-accent-500/10'
                          : 'border-zinc-200 bg-white dark:border-white/[0.08] dark:bg-carbon-950',
                      )}
                    >
                      <img
                        src={p.thumbnail}
                        alt={`Page ${p.page}`}
                        className={cn(
                          'h-28 w-full rounded-lg bg-zinc-100 object-contain dark:bg-zinc-900',
                          isSel && mode === 'delete' && 'opacity-45 grayscale',
                        )}
                      />
                      <div className="mt-1.5 flex items-center justify-between px-1">
                        <span className="font-mono text-[11px] font-medium">Page {p.page}</span>
                        {isSel && (
                          <span
                            className={cn(
                              'flex h-4 w-4 items-center justify-center rounded-full text-white',
                              mode === 'delete' ? 'bg-rose-500' : 'bg-accent-600',
                            )}
                          >
                            {mode === 'delete' ? <Trash2 className="h-2.5 w-2.5" /> : <Check className="h-2.5 w-2.5" />}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            ) : null}

            {processing && <ProgressBar value={progress} label="Rebuilding PDF…" />}

            <div className="flex justify-end gap-3">
              <button onClick={() => setSelected(new Set())} className="btn-secondary">Clear Selection</button>
              <button
                onClick={handleRun}
                disabled={processing || selected.size === 0 || (mode === 'delete' && Boolean(inspect) && selected.size >= (inspect?.page_count || 0))}
                className="btn-primary"
              >
                <Play className="h-4 w-4" />
                {mode === 'delete' ? `Delete ${selected.size} Page(s)` : `Extract ${selected.size} Page(s)`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
