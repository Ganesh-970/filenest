import React, { useEffect, useState } from 'react';
import { Download, Play, RotateCcw, Server, ShieldCheck } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError, resolveApiUrl, triggerDownload } from '../../services/api';
import { clientCompressImage } from '../../services/clientProcessors';
import { cn } from '../../utils/cn';
import { formatBytes, formatReduction } from '../../utils/format';

export const ImageCompressTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [origPreview, setOrigPreview] = useState<string | null>(null);
  const [quality, setQuality] = useState(72);
  const [format, setFormat] = useState<'original' | 'jpg' | 'webp' | 'png'>('original');
  const [useServer, setUseServer] = useState(false);
  const [sliderPos, setSliderPos] = useState(50);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{
    url: string;
    filename: string;
    origSize: number;
    outSize: number;
    reduction: number;
    engine: string;
    note?: string;
    isBlob: boolean;
  } | null>(null);

  const selectFile = (f: File) => {
    if (origPreview) URL.revokeObjectURL(origPreview);
    if (result?.isBlob) URL.revokeObjectURL(result.url);
    setFile(f);
    setOrigPreview(URL.createObjectURL(f));
    setResult(null);
    setError(null);
    // For PNG compression, default to Server Pillow because it supports adaptive quantization
    if (f.type === 'image/png') setUseServer(true);
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(jpe?g|png|webp)$/i.test(f.name));
    if (incoming) selectFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const reset = () => {
    if (origPreview) URL.revokeObjectURL(origPreview);
    if (result?.isBlob) URL.revokeObjectURL(result.url);
    setFile(null);
    setOrigPreview(null);
    setResult(null);
    setError(null);
    setProgress(0);
  };

  const handleCompress = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      if (!useServer) {
        const res = await clientCompressImage(file, quality, format);
        setProgress(100);
        setResult({
          url: res.url,
          filename: res.filename,
          origSize: res.originalSize,
          outSize: res.outputSize,
          reduction: res.reductionPercent,
          engine: 'browser-canvas',
          note: res.keptOriginal
            ? 'Already well-compressed — kept original file to avoid increasing size.'
            : 'Processed privately in your browser without uploading.',
          isBlob: true,
        });
        api.recordClientHistory({
          original_filename: file.name,
          tool_slug: 'image-compressor',
          tool_name: 'Image Compressor',
          category: 'image',
          input_size_bytes: res.originalSize,
          output_size_bytes: res.outputSize,
          reduction_percent: res.reductionPercent,
          output_filename: res.filename,
          engine: 'browser-canvas',
        });
      } else {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('quality', String(quality));
        fd.append('output_format', format);
        const res = await api.postProcess('/api/image/compress', fd, setProgress);
        setResult({
          url: resolveApiUrl(`/api/files/${res.artifact_id}/preview`),
          filename: res.filename,
          origSize: res.original_size_bytes,
          outSize: res.output_size_bytes,
          reduction: res.reduction_percent,
          engine: res.engine || 'pillow',
          note: res.notes?.[0],
          isBlob: false,
        });
      }
      toast.success('Image compressed', 'Drag the comparison slider to inspect quality.');
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Compression failed.';
      setError(msg);
      toast.error('Compression failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept="image/jpeg,image/png,image/webp"
            acceptedExtensions={['.jpg', '.jpeg', '.png', '.webp']}
            onFiles={(fs) => selectFile(fs[0])}
            onRejected={(m) => toast.error('File skipped', m)}
            title="Upload an image to compress"
            subtitle="Adjust quality, preview real before/after differences side-by-side, and see actual byte savings."
            buttonLabel="Select Image"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">Original: {formatBytes(file.size)}</p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">Change Image</button>
            </div>

            <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-navy-950/60">
              <div>
                <label className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                  <span>Quality Level</span>
                  <span className="font-mono">{quality}%</span>
                </label>
                <input
                  type="range"
                  min={15}
                  max={95}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="mt-2 w-full accent-indigo-600"
                />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Output Format
                </label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as 'original' | 'jpg' | 'webp' | 'png')}
                  className="input-field !py-2"
                >
                  <option value="original">Keep Original</option>
                  <option value="webp">WEBP (Best Ratio)</option>
                  <option value="jpg">JPG (Universal)</option>
                  <option value="png">PNG (Quantized)</option>
                </select>
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Engine
                </label>
                <button
                  type="button"
                  onClick={() => setUseServer((v) => !v)}
                  className={cn(
                    'flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold',
                    useServer
                      ? 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
                      : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
                  )}
                >
                  {useServer ? <Server className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                  {useServer ? 'Backend Pillow' : 'Browser Privacy'}
                </button>
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Compressing image..." />}

            <div className="flex flex-wrap justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">
                <RotateCcw className="h-4 w-4" /> Reset
              </button>
              <button onClick={handleCompress} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Compressing...' : result ? 'Re-compress' : 'Compress Image'}
              </button>
            </div>

            {result && origPreview && (
              <div className="space-y-4 border-t border-slate-200 pt-6 dark:border-slate-800 animate-slide-up">
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                    <p className="text-[11px] uppercase text-slate-500">Original Size</p>
                    <p className="mt-1 font-mono text-sm font-semibold">{formatBytes(result.origSize)}</p>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
                    <p className="text-[11px] uppercase text-slate-500">Compressed Size</p>
                    <p className="mt-1 font-mono text-sm font-semibold">{formatBytes(result.outSize)}</p>
                  </div>
                  <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-500/10">
                    <p className="text-[11px] uppercase text-emerald-700 dark:text-emerald-300">Saved</p>
                    <p className="mt-1 font-mono text-sm font-bold text-emerald-700 dark:text-emerald-300">
                      {formatReduction(result.reduction)}
                    </p>
                  </div>
                  <div className="flex items-center justify-end">
                    <button
                      onClick={() => triggerDownload(result.url, result.filename)}
                      className="btn-primary w-full"
                    >
                      <Download className="h-4 w-4" /> Download
                    </button>
                  </div>
                </div>

                {result.note && (
                  <p className="rounded-xl bg-indigo-50/60 px-3.5 py-2 text-xs text-slate-700 dark:bg-indigo-500/10 dark:text-slate-300">
                    {result.note}
                  </p>
                )}

                <div>
                  <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-500">
                    <span>Before (Original)</span>
                    <span>Drag slider to compare</span>
                    <span>After (Compressed)</span>
                  </div>
                  <div className="relative mx-auto flex h-80 w-full max-w-2xl select-none items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-navy-950">
                    <img src={result.url} alt="Compressed" className="h-full w-full object-contain" />
                    <div
                      className="absolute inset-0 overflow-hidden"
                      style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                    >
                      <img src={origPreview} alt="Original" className="h-full w-full object-contain" />
                    </div>
                    <div
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-indigo-500 shadow"
                      style={{ left: `${sliderPos}%` }}
                    />
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={sliderPos}
                      onChange={(e) => setSliderPos(Number(e.target.value))}
                      aria-label="Before and after comparison slider"
                      className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0"
                    />
                  </div>
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
