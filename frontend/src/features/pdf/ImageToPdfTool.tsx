import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, GripVertical, Play, Trash2, Upload } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert, ResultPanel } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError } from '../../services/api';
import type { ProcessResult } from '../../types';
import { formatBytes } from '../../utils/format';

interface QueuedImage {
  id: string;
  file: File;
  preview: string;
}

export const ImageToPdfTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [items, setItems] = useState<QueuedImage[]>([]);
  const [pageSize, setPageSize] = useState<'a4' | 'letter' | 'fit'>('a4');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [marginPt, setMarginPt] = useState(24);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ProcessResult | null>(null);

  const addFiles = (files: File[]) => {
    const newItems = files.map((file, i) => ({
      id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2)}`,
      file,
      preview: URL.createObjectURL(file),
    }));
    setItems((prev) => [...prev, ...newItems]);
    setResult(null);
    setError(null);
  };

  useEffect(() => {
    const incoming = consumePendingFiles().filter((f) => f.type.startsWith('image/'));
    if (incoming.length) addFiles(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    return () => {
      items.forEach((it) => URL.revokeObjectURL(it.preview));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const moveItem = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    setItems((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next;
    });
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) URL.revokeObjectURL(target.preview);
      return prev.filter((i) => i.id !== id);
    });
  };

  const reset = () => {
    items.forEach((it) => URL.revokeObjectURL(it.preview));
    setItems([]);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleConvert = async () => {
    if (items.length === 0) return;
    setProcessing(true);
    setError(null);
    setProgress(10);
    try {
      const fd = new FormData();
      items.forEach((it) => fd.append('files', it.file));
      fd.append('page_size', pageSize);
      fd.append('orientation', orientation);
      fd.append('margin_pt', String(marginPt));
      const res = await api.postProcess('/api/pdf/image-to-pdf', fd, setProgress);
      setResult(res);
      toast.success('PDF created', `Combined ${items.length} image(s) into ${res.filename}`);
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : 'Failed to convert images to PDF.';
      setError(msg);
      toast.error('Conversion failed', msg);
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
          accept="image/*"
          acceptedExtensions={['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.gif', '.tiff', '.tif']}
          multiple
          onFiles={addFiles}
          onRejected={(msg) => toast.error('File skipped', msg)}
          title={items.length ? 'Add more images' : 'Drop images to combine into a PDF'}
          subtitle="Supports JPG, PNG, WEBP, BMP, TIFF, and GIF. Drag thumbnails below to set page order."
          buttonLabel={items.length ? 'Add Images' : 'Select Images'}
          size={items.length ? 'compact' : 'default'}
        />

        {items.length > 0 && (
          <>
            <div>
              <div className="mb-3 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Page Order ({items.length} {items.length === 1 ? 'image' : 'images'})
                </p>
                <button
                  onClick={reset}
                  className="text-xs font-medium text-rose-600 hover:underline dark:text-rose-400"
                >
                  Clear all
                </button>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                {items.map((item, idx) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={() => setDragIdx(idx)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => {
                      if (dragIdx !== null) moveItem(dragIdx, idx);
                      setDragIdx(null);
                    }}
                    className="group relative flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition-all hover:border-indigo-300 dark:border-slate-700 dark:bg-navy-950"
                  >
                    <div className="relative h-32 w-full bg-slate-200/60 dark:bg-slate-900">
                      <img
                        src={item.preview}
                        alt={item.file.name}
                        className="h-full w-full object-contain p-1"
                      />
                      <span className="absolute left-2 top-2 rounded-md bg-slate-900/80 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-white">
                        #{idx + 1}
                      </span>
                      <span className="absolute right-2 top-2 cursor-grab rounded-md bg-white/90 p-1 text-slate-500 shadow-sm dark:bg-navy-900/90">
                        <GripVertical className="h-3.5 w-3.5" />
                      </span>
                    </div>
                    <div className="p-2.5">
                      <p className="truncate text-xs font-medium text-slate-800 dark:text-slate-200">
                        {item.file.name}
                      </p>
                      <p className="mt-0.5 font-mono text-[11px] text-slate-500">
                        {formatBytes(item.file.size)}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <div className="flex gap-1">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => moveItem(idx, idx - 1)}
                            className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
                            title="Move earlier"
                          >
                            <ArrowUp className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === items.length - 1}
                            onClick={() => moveItem(idx, idx + 1)}
                            className="rounded-lg border border-slate-200 bg-white p-1 text-slate-600 hover:bg-slate-100 disabled:opacity-30 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300"
                            title="Move later"
                          >
                            <ArrowDown className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeItem(item.id)}
                          className="rounded-lg p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-500/10"
                          title="Remove"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-navy-950/60">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Page Size
                </label>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(e.target.value as 'a4' | 'letter' | 'fit')}
                  className="input-field"
                >
                  <option value="a4">A4 (210 × 297 mm)</option>
                  <option value="letter">US Letter (8.5 × 11 in)</option>
                  <option value="fit">Fit to Image Dimensions</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Orientation
                </label>
                <select
                  value={orientation}
                  onChange={(e) => setOrientation(e.target.value as 'auto' | 'portrait' | 'landscape')}
                  disabled={pageSize === 'fit'}
                  className="input-field disabled:opacity-50"
                >
                  <option value="auto">Auto (Match Image)</option>
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Page Margin</span>
                  <span className="font-mono">{marginPt} pt</span>
                </label>
                <input
                  type="range"
                  min={0}
                  max={72}
                  step={4}
                  value={marginPt}
                  onChange={(e) => setMarginPt(Number(e.target.value))}
                  className="mt-2.5 w-full accent-indigo-600"
                />
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Generating PDF..." />}

            <div className="flex flex-wrap items-center justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">
                Reset
              </button>
              <button onClick={handleConvert} disabled={processing} className="btn-primary">
                {processing ? <Upload className="h-4 w-4 animate-bounce" /> : <Play className="h-4 w-4" />}
                {processing ? 'Converting...' : `Convert ${items.length} Image${items.length > 1 ? 's' : ''} to PDF`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
