import React, { useEffect, useState } from 'react';
import { Check, Loader2, Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { PdfInspectResponse, ProcessResult } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/format';

export const PdfToImagesTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [inspect, setInspect] = useState<PdfInspectResponse | null>(null);
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [selectedPages, setSelectedPages] = useState<Set<number>>(new Set());
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [dpi, setDpi] = useState(150);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const loadFile = async (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    setLoadingThumbs(true);
    try {
      const info = await api.inspectPdf(f, 40);
      setInspect(info);
      setSelectedPages(new Set(info.pages.map((p) => p.page)));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to read PDF pages.');
      setInspect(null);
    } finally {
      setLoadingThumbs(false);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) loadFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const togglePage = (pageNum: number) => {
    setSelectedPages((prev) => {
      const next = new Set(prev);
      if (next.has(pageNum)) next.delete(pageNum);
      else next.add(pageNum);
      return next;
    });
  };

  const reset = () => {
    setFile(null);
    setInspect(null);
    setSelectedPages(new Set());
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleConvert = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(12);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('image_format', format);
      fd.append('dpi', String(dpi));
      if (inspect && selectedPages.size > 0 && selectedPages.size < inspect.page_count) {
        fd.append('pages', Array.from(selectedPages).sort((a, b) => a - b).join(','));
      } else {
        fd.append('pages', 'all');
      }
      const res = await api.postProcess('/api/pdf/to-images', fd, setProgress);
      setResult(res);
      toast.success('Images ready', res.filename);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'PDF to Image conversion failed.';
      setError(msg);
      toast.error('Conversion failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} showPdfPreview={false} />;

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept=".pdf,application/pdf"
            acceptedExtensions={['.pdf']}
            onFiles={(files) => loadFile(files[0])}
            onRejected={(m) => toast.error('Invalid file', m)}
            title="Upload a PDF to export pages as images"
            subtitle="Choose individual pages or export the entire document as PNG or JPG."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">
                  {formatBytes(file.size)}
                  {inspect ? ` • ${inspect.page_count} page(s)` : ''}
                </p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">
                Change File
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-2 dark:border-slate-800 dark:bg-navy-950/60">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Output Format
                </label>
                <div className="flex gap-2">
                  {(['png', 'jpg'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setFormat(fmt)}
                      className={cn(
                        'flex-1 rounded-xl border px-3 py-2 text-sm font-semibold uppercase transition-colors',
                        format === fmt
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300',
                      )}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="mb-1.5 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Resolution (DPI)</span>
                  <span className="font-mono">{dpi} DPI</span>
                </label>
                <input
                  type="range"
                  min={72}
                  max={300}
                  step={6}
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="mt-2.5 w-full accent-indigo-600"
                />
              </div>
            </div>

            {loadingThumbs && (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Rendering page previews...
              </div>
            )}

            {inspect && inspect.pages.length > 0 && (
              <div>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">
                    Select Pages ({selectedPages.size} of {inspect.page_count})
                  </p>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedPages(new Set(inspect.pages.map((p) => p.page)))}
                      className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400"
                    >
                      Select all
                    </button>
                    <button
                      type="button"
                      onClick={() => setSelectedPages(new Set())}
                      className="text-xs font-medium text-slate-500 hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 md:grid-cols-5">
                  {inspect.pages.map((p) => {
                    const active = selectedPages.has(p.page);
                    return (
                      <button
                        key={p.page}
                        type="button"
                        onClick={() => togglePage(p.page)}
                        className={cn(
                          'relative overflow-hidden rounded-xl border-2 bg-white p-1.5 text-left transition-all dark:bg-navy-950',
                          active
                            ? 'border-indigo-500 ring-2 ring-indigo-500/20'
                            : 'border-slate-200 opacity-65 hover:opacity-100 dark:border-slate-700',
                        )}
                      >
                        <img
                          src={p.thumbnail}
                          alt={`Page ${p.page}`}
                          className="h-28 w-full rounded-lg object-contain bg-slate-100 dark:bg-slate-900"
                        />
                        <div className="mt-1.5 flex items-center justify-between px-1">
                          <span className="font-mono text-[11px] font-medium text-slate-600 dark:text-slate-300">
                            Page {p.page}
                          </span>
                          {active && (
                            <span className="flex h-4 w-4 items-center justify-center rounded-full bg-indigo-600 text-white">
                              <Check className="h-3 w-3" />
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
                {inspect.truncated && (
                  <p className="mt-2 text-xs text-slate-500">
                    Showing first {inspect.thumbnails_rendered} page previews. Leave all selected to export all {inspect.page_count} pages.
                  </p>
                )}
              </div>
            )}

            {processing && <ProgressBar value={progress} label="Rendering PDF pages..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">
                Reset
              </button>
              <button
                onClick={handleConvert}
                disabled={processing || (Boolean(inspect) && selectedPages.size === 0)}
                className="btn-primary"
              >
                <Play className="h-4 w-4" />
                {processing
                  ? 'Exporting...'
                  : selectedPages.size === 1
                    ? `Export Page as ${format.toUpperCase()}`
                    : `Export ${selectedPages.size || inspect?.page_count || ''} Pages as ZIP`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
