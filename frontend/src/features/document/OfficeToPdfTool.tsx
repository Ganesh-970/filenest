import React, { useEffect, useState } from 'react';
import { Info, Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { CapabilitiesResponse, ProcessResult, ToolDefinition } from '../../types';
import { formatBytes } from '../../utils/format';

const ENDPOINT_MAP: Record<string, string> = {
  'word-to-pdf': '/api/document/word-to-pdf',
  'ppt-to-pdf': '/api/document/ppt-to-pdf',
  'excel-to-pdf': '/api/document/excel-to-pdf',
};

export const OfficeToPdfTool: React.FC<{ tool: ToolDefinition }> = ({ tool }) => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [caps, setCaps] = useState<CapabilitiesResponse | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    api.capabilities().then(setCaps).catch(() => null);
  }, []);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) =>
      tool.acceptedExtensions.some((ext) => f.name.toLowerCase().endsWith(ext)),
    );
    if (incoming) setFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tool.slug]);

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
    setProgress(12);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const endpoint = ENDPOINT_MAP[tool.slug];
      const res = await api.postProcess(endpoint, fd, setProgress);
      setResult(res);
      toast.success('Converted to PDF', res.filename);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Office document conversion failed.';
      setError(msg);
      toast.error('Conversion failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} />;

  return (
    <div className="space-y-6">
      {caps && (
        <div
          className={`flex items-start gap-3 rounded-2xl border p-4 text-xs leading-relaxed ${
            caps.libreoffice_available
              ? 'border-emerald-200 bg-emerald-50/70 text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-200'
              : 'border-indigo-200/80 bg-indigo-50/60 text-slate-700 dark:border-indigo-500/20 dark:bg-indigo-500/5 dark:text-slate-300'
          }`}
        >
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <div>
            <p className="font-semibold">
              {caps.libreoffice_available
                ? 'Engine: LibreOffice Headless (High-Fidelity Mode)'
                : 'Engine: Built-in Python Office Renderer (LibreOffice Not Detected)'}
            </p>
            <p className="mt-0.5">{caps.office_engine_note}</p>
          </div>
        </div>
      )}

      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept={tool.acceptAttr}
            acceptedExtensions={tool.acceptedExtensions}
            onFiles={(fs) => {
              setFile(fs[0]);
              setError(null);
            }}
            onRejected={(m) => toast.error('Unsupported file', m)}
            title={`Upload your ${tool.acceptedExtensions.map((e) => e.replace('.', '').toUpperCase()).join(' / ')} file`}
            subtitle="Legacy binary formats (.doc/.ppt/.xls) should be saved as modern OOXML (.docx/.pptx/.xlsx) first."
            buttonLabel="Select Document"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">{formatBytes(file.size)}</p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">Change File</button>
            </div>
            {processing && <ProgressBar value={progress} label="Converting document to PDF..." />}
            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">Reset</button>
              <button onClick={handleConvert} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Converting...' : 'Convert to PDF'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
