import React, { useEffect, useState } from 'react';
import { Play } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

export const WatermarkPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [text, setText] = useState('CONFIDENTIAL');
  const [opacity, setOpacity] = useState(0.28);
  const [fontSize, setFontSize] = useState(44);
  const [rotation, setRotation] = useState(45);
  const [position, setPosition] = useState('center');
  const [colorHex, setColorHex] = useState('#4f46e5');
  const [pages, setPages] = useState('all');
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

  const handleApply = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(15);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('text', text);
      fd.append('opacity', String(opacity));
      fd.append('font_size', String(fontSize));
      fd.append('rotation', String(rotation));
      fd.append('position', position);
      fd.append('color_hex', colorHex);
      fd.append('pages', pages);
      const res = await api.postProcess('/api/pdf/watermark', fd, setProgress);
      setResult(res);
      toast.success('Watermark added', `Generated ${res.filename}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to apply watermark.';
      setError(msg);
      toast.error('Watermark failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (result) return <ResultPanel result={result} onReset={reset} />;

  const posStyle: Record<string, string> = {
    center: 'items-center justify-center',
    'top-left': 'items-start justify-start p-6',
    'top-right': 'items-start justify-end p-6',
    'bottom-left': 'items-end justify-start p-6',
    'bottom-right': 'items-end justify-end p-6',
    tile: 'items-center justify-center',
  };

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
            title="Upload a PDF to stamp a watermark"
            subtitle="Customize text, opacity, angle, font size, color, position, and target pages."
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

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Watermark Text
                  </label>
                  <input value={text} onChange={(e) => setText(e.target.value)} className="input-field" placeholder="e.g. CONFIDENTIAL" maxLength={120} />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Position
                    </label>
                    <select value={position} onChange={(e) => setPosition(e.target.value)} className="input-field">
                      <option value="center">Center</option>
                      <option value="tile">Tiled Pattern</option>
                      <option value="top-left">Top Left</option>
                      <option value="top-right">Top Right</option>
                      <option value="bottom-left">Bottom Left</option>
                      <option value="bottom-right">Bottom Right</option>
                    </select>
                  </div>
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={colorHex}
                        onChange={(e) => setColorHex(e.target.value)}
                        className="h-10 w-12 cursor-pointer rounded-lg border border-slate-200 p-0.5 dark:border-slate-700"
                      />
                      <input value={colorHex} onChange={(e) => setColorHex(e.target.value)} className="input-field font-mono" />
                    </div>
                  </div>
                </div>

                <div>
                  <label className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                    <span>Opacity</span>
                    <span className="font-mono">{Math.round(opacity * 100)}%</span>
                  </label>
                  <input type="range" min={0.05} max={1} step={0.01} value={opacity} onChange={(e) => setOpacity(Number(e.target.value))} className="w-full accent-indigo-600" />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Font Size</span>
                      <span className="font-mono">{fontSize}pt</span>
                    </label>
                    <input type="range" min={12} max={110} step={2} value={fontSize} onChange={(e) => setFontSize(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </div>
                  <div>
                    <label className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Rotation</span>
                      <span className="font-mono">{rotation}°</span>
                    </label>
                    <input type="range" min={-90} max={90} step={5} value={rotation} onChange={(e) => setRotation(Number(e.target.value))} className="w-full accent-indigo-600" />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Pages (leave as &quot;all&quot; or e.g. &quot;1, 3-5&quot;)
                  </label>
                  <input value={pages} onChange={(e) => setPages(e.target.value)} className="input-field font-mono" />
                </div>
              </div>

              <div className="flex flex-col">
                <p className="mb-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Live Placement Preview
                </p>
                <div className={`relative flex h-80 w-full overflow-hidden rounded-xl border border-slate-200 bg-white shadow-inner dark:border-slate-700 ${posStyle[position] || 'items-center justify-center'}`}>
                  <div className="pointer-events-none absolute inset-6 space-y-3 opacity-35">
                    <div className="h-3 w-2/3 rounded bg-slate-300" />
                    <div className="h-2.5 w-full rounded bg-slate-200" />
                    <div className="h-2.5 w-5/6 rounded bg-slate-200" />
                    <div className="h-2.5 w-full rounded bg-slate-200" />
                    <div className="h-2.5 w-4/5 rounded bg-slate-200" />
                    <div className="mt-6 h-3 w-1/2 rounded bg-slate-300" />
                    <div className="h-2.5 w-full rounded bg-slate-200" />
                    <div className="h-2.5 w-3/4 rounded bg-slate-200" />
                  </div>
                  {position === 'tile' ? (
                    <div className="pointer-events-none grid grid-cols-2 gap-12">
                      {[0, 1, 2, 3].map((k) => (
                        <span
                          key={k}
                          className="select-none whitespace-nowrap font-bold"
                          style={{
                            color: colorHex,
                            opacity,
                            fontSize: `${Math.max(12, Math.round(fontSize * 0.42))}px`,
                            transform: `rotate(${-rotation}deg)`,
                          }}
                        >
                          {text || 'WATERMARK'}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span
                      className="pointer-events-none select-none whitespace-nowrap font-bold"
                      style={{
                        color: colorHex,
                        opacity,
                        fontSize: `${Math.max(14, Math.round(fontSize * 0.55))}px`,
                        transform: `rotate(${-rotation}deg)`,
                      }}
                    >
                      {text || 'WATERMARK'}
                    </span>
                  )}
                </div>
                <p className="mt-2 text-xs text-slate-500">
                  Mock page layout showing approximate watermark placement and angle. Download to inspect final PDF.
                </p>
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Stamping watermark..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">Reset</button>
              <button onClick={handleApply} disabled={processing || !text.trim()} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Applying...' : 'Add Watermark'}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
