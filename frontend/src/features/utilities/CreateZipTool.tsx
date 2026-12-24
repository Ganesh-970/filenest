import React, { useEffect, useState } from 'react';
import { FileArchive, Trash2 } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const CreateZipTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [files, setFiles] = useState<File[]>([]);
  const [archiveName, setArchiveName] = useState('filenest_archive');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles();
    if (incoming.length) setFiles(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
  };

  const handleZip = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      fd.append('archive_name', archiveName || 'filenest_archive');
      const res = await api.postProcess('/api/utilities/create-zip', fd, setProgress);
      setResult(res);
      toast.success('ZIP created', `${files.length} file(s) compressed.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'ZIP creation failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} showPdfPreview={false} />;

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        <Dropzone
          multiple
          onFiles={(fs) => setFiles((prev) => [...prev, ...fs].slice(0, 20))}
          title="Drop any files to compress into a .ZIP archive"
          subtitle="Bundle up to 20 files of any type with standard DEFLATE compression."
          buttonLabel={files.length ? 'Add More Files' : 'Select Files'}
          size={files.length ? 'compact' : 'default'}
        />

        {files.length > 0 && (
          <>
            <div className="max-w-sm">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Archive Filename</label>
              <div className="flex items-center gap-2">
                <input value={archiveName} onChange={(e) => setArchiveName(e.target.value)} className="input-field font-mono" />
                <span className="font-mono text-xs text-zinc-500">.zip</span>
              </div>
            </div>

            <div className="max-h-56 divide-y divide-zinc-100 overflow-y-auto rounded-xl border border-zinc-200 dark:divide-white/[0.06] dark:border-white/[0.08]">
              {files.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span className="truncate font-medium text-zinc-900 dark:text-zinc-200">{f.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-zinc-500">{formatBytes(f.size)}</span>
                    <button onClick={() => setFiles((p) => p.filter((_, idx) => idx !== i))} className="text-rose-500">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {processing && <ProgressBar value={progress} label="Compressing ZIP archive..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} className="btn-secondary">Clear</button>
              <button onClick={handleZip} disabled={processing} className="btn-primary">
                <FileArchive className="h-4 w-4" /> Create ZIP ({files.length})
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
