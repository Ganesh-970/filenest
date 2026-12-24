import React, { useEffect, useState } from 'react';
import { Hash, Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/format';

const POSITIONS = [
  'top-left', 'top-center', 'top-right',
  'bottom-left', 'bottom-center', 'bottom-right',
] as const;

export const PageNumbersPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [position, setPosition] = useState<(typeof POSITIONS)[number]>('bottom-center');
  const [fmt, setFmt] = useState('n_of_total');
  const [fontSize, setFontSize] = useState(10);
  const [startNumber, setStartNumber] = useState(1);
  const [colorHex, setColorHex] = useState('#52525b');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.pdf'));
    if (incoming) setFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewLabel =
    fmt === 'simple' ? String(startNumber)
      : fmt === 'page_n' ? `Page ${startNumber}`
        : fmt === 'page_n_of_total' ? `Page ${startNumber} of ${startNumber + 4}`
          : `${startNumber} / ${startNumber + 4}`;

  const reset = () => {
    setFile(null);
    setResult(null);
    setError(null);
  };

  const handleApply = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('position', position);
      fd.append('fmt', fmt);
      fd.append('font_size', String(fontSize));
      fd.append('start_number', String(startNumber));
      fd.append('color_hex', colorHex);
      const res = await api.postProcess('/api/pdf/page-numbers', fd, setProgress);
      setResult(res);
      toast.success('Page numbers added', res.filename);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to add page numbers.');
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
            title="Upload a PDF to add page numbers"
            subtitle="Choose header or footer alignment, label format, font size, and starting number."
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

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="mb-2 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Placement</label>
                  <div className="grid grid-cols-3 gap-2">
                    {POSITIONS.map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setPosition(p)}
                        className={cn(
                          'rounded-lg border px-2.5 py-2 font-mono text-[11px] font-medium capitalize',
                          position === p
                            ? 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                            : 'border-zinc-200 text-zinc-600 dark:border-white/[0.1] dark:text-zinc-400',
                        )}
                      >
                        {p.replace('-', ' ')}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Format</label>
                    <select value={fmt} onChange={(e) => setFmt(e.target.value)} className="input-field">
                      <option value="n_of_total">1 / 5</option>
                      <option value="simple">1</option>
                      <option value="page_n">Page 1</option>
                      <option value="page_n_of_total">Page 1 of 5</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Start Number</label>
                    <input type="number" min={1} value={startNumber} onChange={(e) => setStartNumber(Math.max(1, Number(e.target.value)))} className="input-field font-mono" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1 flex justify-between text-xs font-semibold text-zinc-700 dark:text-zinc-300">
                      <span>Font Size</span><span className="font-mono">{fontSize}pt</span>
                    </label>
                    <input type="range" min={8} max={20} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="mt-2 w-full accent-accent-500" />
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Color</label>
                    <div className="flex items-center gap-2">
                      <input type="color" value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="h-9 w-11 rounded border border-zinc-200 dark:border-white/[0.1]" />
                      <input value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="input-field !py-1.5 font-mono text-xs" />
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex flex-col">
                <p className="mb-2 text-xs font-semibold text-zinc-700 dark:text-zinc-300">Position Preview</p>
                <div className="relative flex h-64 flex-col justify-between rounded-xl border border-zinc-200 bg-white p-5 shadow-inner dark:border-white/[0.1]">
                  <div className={cn('text-xs font-medium', position.endsWith('left') ? 'text-left' : position.endsWith('right') ? 'text-right' : 'text-center')}>
                    {position.startsWith('top') && (
                      <span style={{ color: colorHex, fontSize: `${Math.max(10, fontSize)}px` }} className="inline-flex items-center gap-1 font-mono">
                        <Hash className="h-3 w-3 opacity-60" />{previewLabel}
                      </span>
                    )}
                  </div>
                  <div className="space-y-2 opacity-25">
                    <div className="h-2.5 w-1/2 rounded bg-zinc-400" />
                    <div className="h-2 w-full rounded bg-zinc-300" />
                    <div className="h-2 w-5/6 rounded bg-zinc-300" />
                    <div className="h-2 w-3/4 rounded bg-zinc-300" />
                  </div>
                  <div className={cn('text-xs font-medium', position.endsWith('left') ? 'text-left' : position.endsWith('right') ? 'text-right' : 'text-center')}>
                    {position.startsWith('bottom') && (
                      <span style={{ color: colorHex, fontSize: `${Math.max(10, fontSize)}px` }} className="font-mono">
                        {previewLabel}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Stamping page numbers..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} className="btn-secondary">Reset</button>
              <button onClick={handleApply} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" /> Add Page Numbers
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
