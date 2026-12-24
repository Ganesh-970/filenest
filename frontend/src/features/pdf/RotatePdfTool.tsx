import React, { useEffect, useState } from 'react';
import { Loader2, Play, RotateCcw, RotateCw } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { PdfInspectResponse, ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const RotatePdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [inspect, setInspect] = useState<PdfInspectResponse | null>(null);
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const loadFile = async (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    setRotations({});
    setLoading(true);
    try {
      const info = await api.inspectPdf(f, 40);
      setInspect(info);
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

  const rotatePage = (pageNum: number, delta: number) => {
    setRotations((prev) => ({
      ...prev,
      [pageNum]: (((prev[pageNum] || 0) + delta) % 360 + 360) % 360,
    }));
  };

  const rotateAll = (delta: number) => {
    if (!inspect) return;
    setRotations((prev) => {
      const next = { ...prev };
      for (const p of inspect.pages) {
        next[p.page] = (((next[p.page] || 0) + delta) % 360 + 360) % 360;
      }
      return next;
    });
  };

  const reset = () => {
    setFile(null);
    setInspect(null);
    setRotations({});
    setResult(null);
    setError(null);
  };

  const handleApply = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('rotations_json', JSON.stringify(rotations));
      const res = await api.postProcess('/api/pdf/rotate', fd, setProgress);
      setResult(res);
      toast.success('Pages rotated', `Saved ${res.filename}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to rotate PDF.';
      setError(msg);
      toast.error('Rotation failed', msg);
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
            title="Upload a PDF to rotate pages"
            subtitle="Preview every page and rotate individual pages or the whole document by 90°."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">
                  {formatBytes(file.size)}{inspect ? ` • ${inspect.page_count} page(s)` : ''}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => rotateAll(-90)} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <RotateCcw className="h-3.5 w-3.5" /> All Left
                </button>
                <button type="button" onClick={() => rotateAll(90)} className="btn-secondary !py-1.5 !px-3 text-xs">
                  <RotateCw className="h-3.5 w-3.5" /> All Right
                </button>
                <button type="button" onClick={reset} className="btn-ghost text-xs">
                  Change File
                </button>
              </div>
            </div>

            {loading && (
              <div className="flex items-center justify-center gap-2 py-8 text-sm text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                Loading page thumbnails...
              </div>
            )}

            {inspect && (
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4">
                {inspect.pages.map((p) => {
                  const deg = rotations[p.page] || 0;
                  return (
                    <div
                      key={p.page}
                      className="flex flex-col rounded-xl border border-slate-200 bg-slate-50/60 p-2.5 dark:border-slate-700 dark:bg-navy-950"
                    >
                      <div className="flex h-36 items-center justify-center overflow-hidden rounded-lg bg-slate-200/60 dark:bg-slate-900">
                        <img
                          src={p.thumbnail}
                          alt={`Page ${p.page}`}
                          style={{ transform: `rotate(${deg}deg)` }}
                          className="max-h-32 max-w-full rounded object-contain transition-transform duration-200"
                        />
                      </div>
                      <div className="mt-2.5 flex items-center justify-between">
                        <span className="font-mono text-xs font-medium text-slate-700 dark:text-slate-300">
                          P{p.page} {deg !== 0 && <span className="text-indigo-600 dark:text-indigo-400">({deg}°)</span>}
                        </span>
                        <div className="flex gap-1">
                          <button
                            type="button"
                            onClick={() => rotatePage(p.page, -90)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
                            title="Rotate 90° left"
                          >
                            <RotateCcw className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => rotatePage(p.page, 90)}
                            className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
                            title="Rotate 90° right"
                          >
                            <RotateCw className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {processing && <ProgressBar value={progress} label="Applying rotations..." />}

            <div className="flex justify-end gap-3">
              <button onClick={() => setRotations({})} disabled={processing} className="btn-secondary">
                Reset Angles
              </button>
              <button onClick={handleApply} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Saving...' : 'Save Rotated PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
