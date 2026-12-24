import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, FileText, GripVertical, Play, Trash2 } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const MergePdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().filter((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming.length) setFiles(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addFiles = (newFiles: File[]) => {
    setFiles((prev) => [...prev, ...newFiles]);
    setResult(null);
    setError(null);
  };

  const move = (from: number, to: number) => {
    if (to < 0 || to >= files.length || from === to) return;
    setFiles((prev) => {
      const next = [...prev];
      const [m] = next.splice(from, 1);
      next.splice(to, 0, m);
      return next;
    });
  };

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleMerge = async () => {
    if (files.length < 2) {
      setError('Please add at least 2 PDF files to merge.');
      return;
    }
    setProcessing(true);
    setError(null);
    setProgress(10);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      const res = await api.postProcess('/api/pdf/merge', fd, setProgress);
      setResult(res);
      toast.success('PDFs merged', `Combined ${files.length} files into ${res.filename}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Could not merge PDF files.';
      setError(msg);
      toast.error('Merge failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} />;

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        <Dropzone
          accept=".pdf,application/pdf"
          acceptedExtensions={['.pdf']}
          multiple
          onFiles={addFiles}
          onRejected={(m) => toast.error('File skipped', m)}
          title={files.length ? 'Add more PDF files' : 'Drop 2 or more PDF files to merge'}
          subtitle="Drag rows up or down to set the exact order of documents in the merged PDF."
          buttonLabel={files.length ? 'Add PDFs' : 'Select PDFs'}
          size={files.length ? 'compact' : 'default'}
        />

        {files.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-slate-900 dark:text-white">
                Merge Queue ({files.length} files)
              </p>
              <button onClick={reset} className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400">
                Clear all
              </button>
            </div>
            {files.map((f, idx) => (
              <div
                key={`${f.name}-${idx}`}
                draggable
                onDragStart={() => setDragIdx(idx)}
                onDragOver={(e) => e.preventDefault()}
                onDrop={() => {
                  if (dragIdx !== null) move(dragIdx, idx);
                  setDragIdx(null);
                }}
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 hover:border-indigo-300 dark:border-slate-700 dark:bg-navy-950"
              >
                <GripVertical className="h-4 w-4 shrink-0 cursor-grab text-slate-400" />
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-rose-50 font-mono text-xs font-bold text-rose-600 dark:bg-rose-500/10 dark:text-rose-400">
                  {idx + 1}
                </span>
                <FileText className="h-4 w-4 shrink-0 text-slate-400" />
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">{f.name}</p>
                  <p className="font-mono text-xs text-slate-500">{formatBytes(f.size)}</p>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => move(idx, idx - 1)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === files.length - 1}
                    onClick={() => move(idx, idx + 1)}
                    className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFiles((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {processing && <ProgressBar value={progress} label="Merging PDF documents..." />}

        {files.length > 0 && (
          <div className="flex justify-end gap-3">
            <button onClick={reset} disabled={processing} className="btn-secondary">
              Reset
            </button>
            <button onClick={handleMerge} disabled={processing || files.length < 2} className="btn-primary">
              <Play className="h-4 w-4" />
              {processing ? 'Merging...' : `Merge ${files.length} PDFs`}
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
