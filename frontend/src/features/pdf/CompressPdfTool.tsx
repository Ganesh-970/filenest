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

const LEVELS = [
  { id: 'low', title: 'Light Compression', desc: 'High image quality (max 2200px, q=85). Best for print & crisp charts.' },
  { id: 'medium', title: 'Balanced (Recommended)', desc: 'Strong size savings (max 1500px, q=68) with sharp screen readability.' },
  { id: 'high', title: 'Maximum Compression', desc: 'Smallest file size (max 1000px, q=48) + strips metadata bloat.' },
] as const;

export const CompressPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [level, setLevel] = useState<'low' | 'medium' | 'high'>('medium');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) setFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleCompress = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(10);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('level', level);
      const res = await api.postProcess('/api/pdf/compress', fd, setProgress);
      setResult(res);
      toast.success(
        'PDF optimized',
        res.reduction_percent > 0
          ? `Reduced file size by ${res.reduction_percent.toFixed(1)}%`
          : 'Already well-optimized (kept original)',
      );
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'PDF compression failed.';
      setError(msg);
      toast.error('Compression failed', msg);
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
            onFiles={(fs) => {
              setFile(fs[0]);
              setError(null);
            }}
            onRejected={(m) => toast.error('File skipped', m)}
            title="Upload a PDF to compress"
            subtitle="Recompresses embedded images and deflates streams. Always reports actual byte savings."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">Original size: {formatBytes(file.size)}</p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">
                Change File
              </button>
            </div>

            <div>
              <p className="mb-3 text-xs font-semibold uppercase tracking-wider text-slate-500">
                Compression Level
              </p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {LEVELS.map((lvl) => (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setLevel(lvl.id)}
                    className={cn(
                      'rounded-xl border p-4 text-left transition-all',
                      level === lvl.id
                        ? 'border-indigo-500 bg-indigo-50/70 ring-2 ring-indigo-500/20 dark:bg-indigo-500/10'
                        : 'border-slate-200 hover:border-slate-300 dark:border-slate-700',
                    )}
                  >
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">{lvl.title}</p>
                    <p className="mt-1.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                      {lvl.desc}
                    </p>
                  </button>
                ))}
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Compressing embedded images & streams..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">
                Reset
              </button>
              <button onClick={handleCompress} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Compressing...' : 'Compress PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
