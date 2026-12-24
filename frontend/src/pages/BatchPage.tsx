import React, { useEffect, useState } from 'react';
import {
  Archive,
  CheckCircle2,
  Download,
  Layers,
  Play,
  RotateCcw,
  Trash2,
  XCircle,
} from 'lucide-react';
import { Dropzone } from '../components/Dropzone';
import { ProgressBar } from '../components/ProgressBar';
import { ErrorAlert } from '../components/ToolLayout';
import { usePendingFiles } from '../hooks/usePendingFiles';
import { useToast } from '../hooks/useToast';
import { api, ApiError, triggerDownload } from '../services/api';
import type { BatchResult } from '../types';
import { formatBytes, formatReduction } from '../utils/format';

const OPERATIONS = [
  { id: 'image-compress', label: 'Image Compress', exts: ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff', '.tif', '.gif'], accept: 'image/*' },
  { id: 'image-convert', label: 'Image Convert', exts: ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff', '.tif', '.gif'], accept: 'image/*' },
  { id: 'image-resize', label: 'Image Resize', exts: ['.jpg', '.jpeg', '.png', '.webp', '.bmp', '.tiff', '.tif', '.gif'], accept: 'image/*' },
  { id: 'pdf-compress', label: 'PDF Compress', exts: ['.pdf'], accept: '.pdf' },
  { id: 'pdf-rotate', label: 'PDF Rotate', exts: ['.pdf'], accept: '.pdf' },
  { id: 'pdf-watermark', label: 'PDF Watermark', exts: ['.pdf'], accept: '.pdf' },
  { id: 'pdf-to-txt', label: 'PDF to TXT', exts: ['.pdf'], accept: '.pdf' },
  { id: 'office-to-pdf', label: 'Office / Text to PDF', exts: ['.docx', '.pptx', '.xlsx', '.txt', '.md'], accept: '.docx,.pptx,.xlsx,.txt,.md' },
];

export const BatchPage: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [operation, setOperation] = useState('image-compress');
  const [files, setFiles] = useState<File[]>([]);
  const [quality, setQuality] = useState(75);
  const [targetFormat, setTargetFormat] = useState('webp');
  const [resizeWidth, setResizeWidth] = useState(1280);
  const [pdfLevel, setPdfLevel] = useState('medium');
  const [angle, setAngle] = useState(90);
  const [watermarkText, setWatermarkText] = useState('CONFIDENTIAL');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BatchResult | null>(null);

  useEffect(() => {
    const incoming = consumePendingFiles();
    if (incoming.length) {
      setFiles(incoming);
      const lower = incoming[0].name.toLowerCase();
      if (lower.endsWith('.pdf')) setOperation('pdf-compress');
      else if (/\.(docx|pptx|xlsx|txt|md)$/i.test(lower)) setOperation('office-to-pdf');
      else setOperation('image-compress');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const currentOp = OPERATIONS.find((o) => o.id === operation) || OPERATIONS[0];

  const handleRun = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError(null);
    setProgress(10);
    try {
      const options: Record<string, unknown> = {
        quality,
        target_format: targetFormat,
        width: resizeWidth,
        maintain_aspect: true,
        level: pdfLevel,
        angle,
        watermark_text: watermarkText,
      };
      const fd = new FormData();
      files.forEach((f) => fd.append('files', f));
      fd.append('operation', operation);
      fd.append('options_json', JSON.stringify(options));
      const res = await api.postBatch(fd, setProgress);
      setResult(res);
      toast.success(
        'Batch finished',
        `${res.succeeded} succeeded${res.failed > 0 ? `, ${res.failed} failed` : ''}.`,
      );
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Batch processing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const reset = () => {
    setFiles([]);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  return (
    <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6 lg:px-8 animate-fade-in space-y-6">
      <div className="flex flex-wrap items-center gap-4">
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-500 to-orange-500 text-white shadow-sm">
          <Layers className="h-7 w-7" />
        </div>
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Batch Processing
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Process up to 20 compatible files in one run. Download individually or as a single ZIP archive.
          </p>
        </div>
      </div>

      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

      <div className="surface-card p-6 space-y-6">
        <div>
          <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
            1. Choose Batch Operation
          </label>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {OPERATIONS.map((op) => (
              <button
                key={op.id}
                type="button"
                onClick={() => {
                  setOperation(op.id);
                  setFiles([]);
                  setResult(null);
                }}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold transition-all ${
                  operation === op.id
                    ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                    : 'border-slate-200 text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:text-slate-300'
                }`}
              >
                {op.label}
              </button>
            ))}
          </div>
        </div>

        {/* Operation-specific settings */}
        <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-navy-950/60">
          {operation === 'image-compress' && (
            <div className="max-w-sm">
              <label className="mb-1 flex justify-between text-xs font-semibold">
                <span>Compression Quality</span>
                <span className="font-mono">{quality}%</span>
              </label>
              <input type="range" min={15} max={95} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="w-full accent-indigo-600" />
            </div>
          )}
          {operation === 'image-convert' && (
            <div className="flex flex-wrap gap-4">
              <div>
                <label className="mb-1 block text-xs font-semibold">Target Format</label>
                <select value={targetFormat} onChange={(e) => setTargetFormat(e.target.value)} className="input-field !py-1.5">
                  <option value="webp">WEBP</option>
                  <option value="jpg">JPG</option>
                  <option value="png">PNG</option>
                  <option value="bmp">BMP</option>
                  <option value="tiff">TIFF</option>
                </select>
              </div>
              <div className="w-48">
                <label className="mb-1 flex justify-between text-xs font-semibold">
                  <span>Quality</span><span className="font-mono">{quality}%</span>
                </label>
                <input type="range" min={20} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="mt-2 w-full accent-indigo-600" />
              </div>
            </div>
          )}
          {operation === 'image-resize' && (
            <div className="max-w-xs">
              <label className="mb-1 block text-xs font-semibold">Max Width (px, aspect ratio preserved)</label>
              <input type="number" min={64} max={8000} value={resizeWidth} onChange={(e) => setResizeWidth(Number(e.target.value))} className="input-field font-mono" />
            </div>
          )}
          {operation === 'pdf-compress' && (
            <div className="max-w-xs">
              <label className="mb-1 block text-xs font-semibold">Compression Level</label>
              <select value={pdfLevel} onChange={(e) => setPdfLevel(e.target.value)} className="input-field">
                <option value="low">Light (High quality)</option>
                <option value="medium">Balanced (Recommended)</option>
                <option value="high">Maximum (Smallest size)</option>
              </select>
            </div>
          )}
          {operation === 'pdf-rotate' && (
            <div className="max-w-xs">
              <label className="mb-1 block text-xs font-semibold">Rotate All Pages By</label>
              <select value={angle} onChange={(e) => setAngle(Number(e.target.value))} className="input-field">
                <option value={90}>90° Clockwise</option>
                <option value={180}>180° Flip</option>
                <option value={270}>90° Counter-Clockwise</option>
              </select>
            </div>
          )}
          {operation === 'pdf-watermark' && (
            <div className="max-w-sm">
              <label className="mb-1 block text-xs font-semibold">Watermark Text</label>
              <input value={watermarkText} onChange={(e) => setWatermarkText(e.target.value)} className="input-field" />
            </div>
          )}
          {(operation === 'pdf-to-txt' || operation === 'office-to-pdf') && (
            <p className="text-xs text-slate-600 dark:text-slate-400">
              All uploaded files will be processed with default high-compatibility settings and bundled into a single downloadable ZIP.
            </p>
          )}
        </div>

        <Dropzone
          accept={currentOp.accept}
          acceptedExtensions={currentOp.exts}
          multiple
          onFiles={(fs) => {
            setFiles((prev) => [...prev, ...fs].slice(0, 20));
            setResult(null);
          }}
          onRejected={(m) => toast.error('Skipped incompatible file', m)}
          title={`2. Drop files for ${currentOp.label}`}
          subtitle={`Allowed: ${currentOp.exts.map((e) => e.replace('.', '').toUpperCase()).join(', ')} (max 20 files)`}
          buttonLabel={files.length ? 'Add More Files' : 'Select Files'}
          size="compact"
        />

        {files.length > 0 && !result && (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                Queued: {files.length} file(s) ({formatBytes(files.reduce((s, f) => s + f.size, 0))})
              </span>
              <button onClick={reset} className="text-xs text-rose-600 hover:underline">Clear queue</button>
            </div>
            <div className="max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-xl border border-slate-200 dark:divide-slate-800 dark:border-slate-700">
              {files.map((f, i) => (
                <div key={`${f.name}-${i}`} className="flex items-center justify-between px-4 py-2 text-xs">
                  <span className="truncate font-medium text-slate-800 dark:text-slate-200">{f.name}</span>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-slate-400">{formatBytes(f.size)}</span>
                    <button
                      onClick={() => setFiles((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-rose-500 hover:opacity-75"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {processing && <ProgressBar value={progress} label={`Processing ${files.length} files...`} />}

        {!result && (
          <div className="flex justify-end gap-3">
            <button onClick={reset} disabled={processing} className="btn-secondary">
              <RotateCcw className="h-4 w-4" /> Reset
            </button>
            <button onClick={handleRun} disabled={processing || files.length === 0} className="btn-primary">
              <Play className="h-4 w-4" /> {processing ? 'Processing...' : `Process ${files.length} File${files.length === 1 ? '' : 's'}`}
            </button>
          </div>
        )}
      </div>

      {result && (
        <div className="surface-card overflow-hidden animate-slide-up">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 bg-emerald-50/60 px-6 py-4 dark:border-slate-800 dark:bg-emerald-500/10">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Batch Complete — {result.succeeded} / {result.total_files} Succeeded
              </h2>
              {result.failed > 0 && (
                <p className="text-xs text-rose-600 dark:text-rose-400">{result.failed} file(s) encountered errors.</p>
              )}
            </div>
            <div className="flex flex-wrap gap-2">
              {result.zip_download_url && result.zip_filename && (
                <button
                  onClick={() => triggerDownload(result.zip_download_url!, result.zip_filename!)}
                  className="btn-primary"
                >
                  <Archive className="h-4 w-4" /> Download All (ZIP)
                </button>
              )}
              <button onClick={reset} className="btn-secondary">New Batch</button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {result.items.map((item, idx) => (
              <div key={idx} className="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 text-sm">
                <div className="flex items-center gap-3 min-w-0">
                  {item.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-500" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 text-rose-500" />
                  )}
                  <div className="min-w-0">
                    <p className="truncate font-medium text-slate-900 dark:text-slate-100">{item.original_filename}</p>
                    {item.status === 'completed' ? (
                      <p className="font-mono text-xs text-slate-500">
                        {formatBytes(item.original_size_bytes)} → {formatBytes(item.output_size_bytes)} ({formatReduction(item.reduction_percent)})
                      </p>
                    ) : (
                      <p className="text-xs text-rose-600 dark:text-rose-400">{item.error}</p>
                    )}
                  </div>
                </div>
                {item.download_url && item.output_filename && (
                  <button
                    onClick={() => triggerDownload(item.download_url!, item.output_filename!)}
                    className="btn-secondary !py-1.5 !px-3 text-xs"
                  >
                    <Download className="h-3.5 w-3.5" /> Download
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
