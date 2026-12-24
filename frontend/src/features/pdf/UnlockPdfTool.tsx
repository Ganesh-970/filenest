import React, { useEffect, useState } from 'react';
import { Unlock } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const UnlockPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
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
    setPassword('');
    setResult(null);
    setError(null);
  };

  const handleUnlock = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('password', password);
      const res = await api.postProcess('/api/pdf/unlock', fd, setProgress);
      setResult(res);
      toast.success('PDF unlocked', 'Encryption removed successfully.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Unable to unlock PDF.');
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
            onFiles={(fs) => setFile(fs[0])}
            title="Upload a password-protected PDF"
            subtitle="Only works for PDFs you own and have the current password for."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 px-4 py-3 dark:border-white/[0.08] dark:bg-carbon-950">
              <div>
                <p className="text-sm font-semibold text-zinc-950 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-zinc-500">{formatBytes(file.size)}</p>
              </div>
              <button onClick={reset} className="btn-secondary !px-3 !py-1.5 text-xs">Change File</button>
            </div>

            <div className="max-w-md">
              <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                Current PDF Password
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password to unlock"
                className="input-field"
              />
            </div>

            {processing && <ProgressBar value={progress} label="Decrypting PDF..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} className="btn-secondary">Reset</button>
              <button onClick={handleUnlock} disabled={processing} className="btn-primary">
                <Unlock className="h-4 w-4" />
                {processing ? 'Unlocking...' : 'Unlock PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
