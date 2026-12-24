import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';

export const TxtToPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('');
  const [fontSize, setFontSize] = useState(11);
  const [pageSize, setPageSize] = useState<'a4' | 'letter'>('a4');
  const [orientation, setOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [monospace, setMonospace] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(txt|md)$/i.test(f.name));
    if (incoming) {
      setFile(incoming);
      incoming.text().then(setText).catch(() => null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    setFile(null);
    setText('');
    setResult(null);
    setError(null);
  };

  const handleConvert = async () => {
    if (!text.trim() && !file) {
      setError('Please upload a .txt file or paste text below.');
      return;
    }
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const fd = new FormData();
      if (text.trim()) fd.append('text', text);
      else if (file) fd.append('file', file);
      fd.append('font_size', String(fontSize));
      fd.append('page_size', pageSize);
      fd.append('orientation', orientation);
      fd.append('monospace', String(monospace));
      const res = await api.postProcess('/api/document/txt-to-pdf', fd, setProgress);
      setResult(res);
      toast.success('PDF generated', res.filename);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'TXT to PDF failed.');
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} />;

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        <Dropzone
          accept=".txt,.md,text/plain"
          acceptedExtensions={['.txt', '.md']}
          onFiles={async (fs) => {
            setFile(fs[0]);
            setText(await fs[0].text());
          }}
          title="Upload a .TXT file (or type/paste directly below)"
          buttonLabel="Select .TXT"
          size="compact"
        />

        <div>
          <label className="mb-1.5 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
            <span>{file ? `Loaded from ${file.name}` : 'Plain Text Content'}</span>
            <span className="font-mono text-slate-400">{text.length.toLocaleString()} chars</span>
          </label>
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Paste or type your plain text here..."
            className="input-field h-56 resize-y font-mono text-xs leading-relaxed"
          />
        </div>

        <div className="grid grid-cols-2 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-4 dark:border-slate-800 dark:bg-navy-950/60">
          <div>
            <label className="mb-1 block text-xs font-semibold">Font Size ({fontSize}pt)</label>
            <input type="range" min={8} max={20} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="mt-2 w-full accent-indigo-600" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Page Size</label>
            <select value={pageSize} onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter')} className="input-field !py-1.5">
              <option value="a4">A4</option>
              <option value="letter">US Letter</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs font-semibold">Orientation</label>
            <select value={orientation} onChange={(e) => setOrientation(e.target.value as 'portrait' | 'landscape')} className="input-field !py-1.5">
              <option value="portrait">Portrait</option>
              <option value="landscape">Landscape</option>
            </select>
          </div>
          <label className="flex items-center gap-2 self-end pb-2 text-xs font-semibold">
            <input type="checkbox" checked={monospace} onChange={(e) => setMonospace(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
            Monospace Font
          </label>
        </div>

        {processing && <ProgressBar value={progress} label="Rendering PDF..." />}

        <div className="flex justify-end gap-3">
          <button onClick={reset} className="btn-secondary">Reset</button>
          <button onClick={handleConvert} disabled={processing || !text.trim()} className="btn-primary">
            <Play className="h-4 w-4" /> Generate PDF
          </button>
        </div>
      </div>
    </div>
  );
};
