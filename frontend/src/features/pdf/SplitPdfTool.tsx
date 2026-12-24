import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/format';

export const SplitPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number | null>(null);
  const [mode, setMode] = useState<'all' | 'ranges'>('all');
  const [ranges, setRanges] = useState('1-2');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const loadFile = async (f: File) => {
    setFile(f);
    setResult(null);
    setError(null);
    try {
      const info = await api.inspectPdf(f, 1);
      setPageCount(info.page_count);
      if (info.page_count >= 2) setRanges(`1-${Math.ceil(info.page_count / 2)}, ${Math.ceil(info.page_count / 2) + 1}-${info.page_count}`);
      else setRanges('1');
    } catch (err) {
      setPageCount(null);
      setError(err instanceof ApiError ? err.message : 'Could not inspect PDF.');
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) loadFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setFile(null);
    setPageCount(null);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleSplit = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(12);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('mode', mode);
      fd.append('ranges', ranges);
      const res = await api.postProcess('/api/pdf/split', fd, setProgress);
      setResult(res);
      toast.success('Split complete', `Generated ${res.filename}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to split PDF.';
      setError(msg);
      toast.error('Split failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} showPdfPreview={!result.meta?.is_zip} />;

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
            title="Upload a PDF to split"
            subtitle="Split every page into its own PDF or extract custom page ranges like '1-3, 4, 5-8'."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">
                  {formatBytes(file.size)}
                  {pageCount ? ` • ${pageCount} total page(s)` : ''}
                </p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">
                Change File
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setMode('all')}
                className={cn(
                  'rounded-xl border p-4 text-left transition-all',
                  mode === 'all'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:bg-indigo-500/10'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700',
                )}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Split All Pages</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Export every page as an individual PDF inside a ZIP archive.
                </p>
              </button>
              <button
                type="button"
                onClick={() => setMode('ranges')}
                className={cn(
                  'rounded-xl border p-4 text-left transition-all',
                  mode === 'ranges'
                    ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:bg-indigo-500/10'
                    : 'border-slate-200 hover:border-slate-300 dark:border-slate-700',
                )}
              >
                <p className="text-sm font-semibold text-slate-900 dark:text-white">Custom Page Ranges</p>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Group specific pages into separate PDFs (e.g., <code className="font-mono">1-3, 4, 5-7</code>).
                </p>
              </button>
            </div>

            {mode === 'ranges' && (
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Page Ranges (comma-separated)
                </label>
                <input
                  value={ranges}
                  onChange={(e) => setRanges(e.target.value)}
                  placeholder="e.g. 1-3, 4, 5-8"
                  className="input-field font-mono"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Each comma-separated entry generates one output PDF file.
                  {pageCount ? ` Valid pages: 1–${pageCount}.` : ''}
                </p>
              </div>
            )}

            {processing && <ProgressBar value={progress} label="Splitting PDF..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">
                Reset
              </button>
              <button onClick={handleSplit} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Splitting...' : 'Split PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
