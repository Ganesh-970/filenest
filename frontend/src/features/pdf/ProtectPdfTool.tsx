import React, { useEffect, useState } from 'react';
import { Eye, EyeOff, Lock } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const ProtectPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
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
    setConfirmPassword('');
    setResult(null);
    setError(null);
  };

  const handleProtect = async () => {
    if (!file) return;
    if (password.length < 3) {
      setError('Password must be at least 3 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('password', password);
      const res = await api.postProcess('/api/pdf/protect', fd, setProgress);
      setResult(res);
      toast.success('PDF encrypted', 'AES-256 password protection applied.');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to encrypt PDF.');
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
            onFiles={(fs) => setFile(fs[0])}
            title="Upload a PDF to encrypt with AES-256"
            subtitle="Sets a strong open password so only authorized recipients can view the file."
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Open Password
                </label>
                <div className="relative">
                  <input
                    type={showPw ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Minimum 3 characters"
                    className="input-field pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPw((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-1 text-zinc-400 hover:text-zinc-700 dark:hover:text-zinc-200"
                    aria-label="Toggle password visibility"
                  >
                    {showPw ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                  Confirm Password
                </label>
                <input
                  type={showPw ? 'text' : 'password'}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="input-field"
                />
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Encrypting PDF with AES-256..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} className="btn-secondary">Reset</button>
              <button onClick={handleProtect} disabled={processing || !password} className="btn-primary">
                <Lock className="h-4 w-4" />
                {processing ? 'Encrypting...' : 'Protect PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
