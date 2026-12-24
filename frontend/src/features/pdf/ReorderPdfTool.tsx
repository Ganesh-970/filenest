import React, { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, GripVertical, Loader2, Play, Trash2 } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { PdfPageInfo, ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const ReorderPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [originalPages, setOriginalPages] = useState<PdfPageInfo[]>([]);
  const [pages, setPages] = useState<PdfPageInfo[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const loadFile = async (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    setLoading(true);
    try {
      const info = await api.inspectPdf(f, 50);
      setOriginalPages(info.pages);
      setPages(info.pages);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to read PDF.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) loadFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= pages.length || from === to) return;
    setPages((prev) => {
      const next = [...prev];
      const [item] = next.splice(from, 1);
      next.splice(to, 0, item);
      return next;
    });
  };

  const reset = () => {
    setFile(null);
    setOriginalPages([]);
    setPages([]);
    setResult(null);
    setError(null);
  };

  const handleSave = async () => {
    if (!file || pages.length === 0) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('order_json', JSON.stringify(pages.map((p) => p.page)));
      const res = await api.postProcess('/api/pdf/reorder', fd, setProgress);
      setResult(res);
      toast.success('PDF updated', `Saved ${pages.length} reordered page(s).`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to reorder pages.';
      setError(msg);
      toast.error('Reorder failed', msg);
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
            onRejected={(m) => toast.error('File skipped', m)}
            title="Upload a PDF to rearrange pages"
            subtitle="Drag page thumbnails into your preferred order or remove unwanted pages."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">
                  {formatBytes(file.size)} • Keeping {pages.length} of {originalPages.length} page(s)
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPages(originalPages)}
                  className="btn-secondary !py-1.5 !px-3 text-xs"
                >
                  Restore Order
                </button>
                <button type="button" onClick={reset} className="btn-ghost text-xs">
                  Change File
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Generating page thumbnails...
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
                {pages.map((p, idx) => (
                  <div
                    key={`${p.page}-${idx}`}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null) move(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    className="group relative rounded-xl border border-slate-200 bg-slate-50 p-2 transition-all hover:border-indigo-400 dark:border-slate-700 dark:bg-navy-950"
                  >
                    <div className="relative flex h-32 items-center justify-center overflow-hidden rounded-lg bg-slate-200/60 dark:bg-slate-900">
                      <img src={p.thumbnail} alt={`Original page ${p.page}`} className="max-h-28 object-contain" />
                      <span className="absolute left-1.5 top-1.5 rounded bg-indigo-600 px-1.5 py-0.5 font-mono text-[10px] font-bold text-white">
                        #{idx + 1}
                      </span>
                      <GripVertical className="absolute right-1 top-1 h-4 w-4 cursor-grab text-slate-500" />
                    </div>
                    <p className="mt-1.5 text-center font-mono text-[11px] text-slate-500">
                      orig p.{p.page}
                    </p>
                    <div className="mt-2 flex items-center justify-between gap-1">
                      <div className="flex gap-1">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => move(idx, idx - 1)}
                          className="rounded border border-slate-200 bg-white p-1 disabled:opacity-30 dark:border-slate-700 dark:bg-navy-900"
                        >
                          <ArrowLeft className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === pages.length - 1}
                          onClick={() => move(idx, idx + 1)}
                          className="rounded border border-slate-200 bg-white p-1 disabled:opacity-30 dark:border-slate-700 dark:bg-navy-900"
                        >
                          <ArrowRight className="h-3 w-3" />
                        </button>
                      </div>
                      <button
                        type="button"
                        disabled={pages.length <= 1}
                        onClick={() => setPages((prev) => prev.filter((_, i) => i !== idx))}
                        className="rounded p-1 text-rose-500 hover:bg-rose-50 disabled:opacity-30 dark:hover:bg-rose-500/10"
                        title="Remove page"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {processing && <ProgressBar value={progress} label="Rebuilding PDF..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">
                Reset
              </button>
              <button onClick={handleSave} disabled={processing || pages.length === 0} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Saving...' : 'Save Reordered PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
