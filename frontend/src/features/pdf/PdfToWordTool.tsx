import React, { useEffect, useState } from 'react';
import { Info, Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const PdfToWordTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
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

  const handleConvert = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await api.postProcess('/api/pdf/to-word', fd, setProgress);
      setResult(res);
      toast.success('DOCX created', `Converted to ${res.filename}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'PDF to Word conversion failed.';
      setError(msg);
      toast.error('Conversion failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} showPdfPreview={false} />;

  return (
    <div className="space-y-6">
      <div className="flex items-start gap-3 rounded-2xl border border-indigo-200/80 bg-indigo-50/60 p-4 text-sm text-slate-700 dark:border-indigo-500/20 dark:bg-indigo-500/5 dark:text-slate-300">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-indigo-600 dark:text-indigo-400" />
        <div>
          <p className="font-semibold text-slate-900 dark:text-white">Conversion Scope & Limitations</p>
          <p className="mt-1 text-xs leading-relaxed">
            Extracts selectable PDF text into an editable Word (<code className="font-mono">.docx</code>) file, preserving headings, paragraphs, bold/italic styles, colors, and approximate sizes. Complex multi-column layouts, vector drawings, and scanned image-only PDFs (without OCR) may not convert identically.
          </p>
        </div>
      </div>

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
            title="Upload a PDF to convert to Word (.docx)"
            subtitle="Creates an editable DOCX document powered by PyMuPDF and python-docx."
            buttonLabel="Select PDF"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">{formatBytes(file.size)}</p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">
                Change File
              </button>
            </div>
            {processing && <ProgressBar value={progress} label="Extracting text and building DOCX..." />}
            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">Reset</button>
              <button onClick={handleConvert} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Converting...' : 'Convert to Word (.docx)'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
