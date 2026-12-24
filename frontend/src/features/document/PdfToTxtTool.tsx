import React, { useEffect, useState } from 'react';
import { Copy, Download, Play, RotateCcw } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError, triggerDownload } from '../../services/api';
import type { TextResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const PdfToTxtTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [includeMarkers, setIncludeMarkers] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<TextResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) setFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
  };

  const handleExtract = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('include_page_markers', String(includeMarkers));
      const res = await api.postText('/api/document/pdf-to-txt', fd, setProgress);
      setResult(res);
      toast.success('Text extracted', `${res.word_count.toLocaleString()} words extracted.`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Text extraction failed.');
    } finally {
      setProcessing(false);
    }
  };

  const copyText = async () => {
    if (!result) return;
    await navigator.clipboard.writeText(result.text);
    toast.success('Copied to clipboard');
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept=".pdf,application/pdf"
            acceptedExtensions={['.pdf']}
            onFiles={(fs) => setFile(fs[0])}
            title="Upload a PDF to extract plain text"
            subtitle="Extracts UTF-8 text with optional page dividers so you can copy or download as .txt."
            buttonLabel="Select PDF"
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

            <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <input
                type="checkbox"
                checked={includeMarkers}
                onChange={(e) => setIncludeMarkers(e.target.checked)}
                className="h-4 w-4 rounded accent-indigo-600"
              />
              Include page separator headers (<code className="font-mono text-xs">--- Page N ---</code>)
            </label>

            {processing && <ProgressBar value={progress} label="Extracting text..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} className="btn-secondary"><RotateCcw className="h-4 w-4" /> Reset</button>
              <button onClick={handleExtract} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" /> {processing ? 'Extracting...' : 'Extract Text'}
              </button>
            </div>

            {result && (
              <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800 animate-slide-up">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap gap-3 font-mono text-xs text-slate-600 dark:text-slate-300">
                    <span>{result.page_count} pages</span>
                    <span>•</span>
                    <span>{result.word_count.toLocaleString()} words</span>
                    <span>•</span>
                    <span>{result.char_count.toLocaleString()} chars</span>
                  </div>
                  <div className="flex gap-2">
                    <button onClick={copyText} className="btn-secondary !py-1.5 !px-3 text-xs">
                      <Copy className="h-3.5 w-3.5" /> Copy Text
                    </button>
                    <button onClick={() => triggerDownload(result.download_url, result.filename)} className="btn-primary !py-1.5 !px-3 text-xs">
                      <Download className="h-3.5 w-3.5" /> Download .TXT
                    </button>
                  </div>
                </div>
                {result.notes.length > 0 && (
                  <p className="rounded-xl bg-amber-50 px-3.5 py-2 text-xs text-amber-800 dark:bg-amber-500/10 dark:text-amber-300">
                    {result.notes[0]}
                  </p>
                )}
                <textarea
                  readOnly
                  value={result.text}
                  className="input-field h-80 resize-y font-mono text-xs leading-relaxed"
                />
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
