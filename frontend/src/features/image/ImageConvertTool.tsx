import React, { useEffect, useState } from 'react';
import { CheckCircle2, Download, Play, RotateCcw, ShieldCheck, Server } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, ApiError, resolveApiUrl, triggerDownload } from '../../services/api';
import { clientConvertImage } from '../../services/clientProcessors';
import type { ToolDefinition } from '../../types';
import { cn } from '../../utils/cn';
import { formatBytes, formatReduction } from '../../utils/format';

interface UnifiedImageOutput {
  url: string;
  filename: string;
  origSize: number;
  outSize: number;
  reduction: number;
  width: number;
  height: number;
  engine: string;
  isBlob: boolean;
}

const FORMATS = ['jpg', 'png', 'webp', 'bmp', 'tiff', 'gif'] as const;

export const ImageConvertTool: React.FC<{ tool: ToolDefinition }> = ({ tool }) => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();

  const defaultTarget =
    tool.slug === 'jpg-to-png'
      ? 'png'
      : tool.slug === 'png-to-jpg'
        ? 'jpg'
        : tool.slug === 'webp-converter'
          ? 'webp'
          : 'png';

  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [targetFormat, setTargetFormat] = useState<string>(defaultTarget);
  const [quality, setQuality] = useState(90);
  const [bgColor, setBgColor] = useState('#ffffff');
  const [useServer, setUseServer] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<UnifiedImageOutput | null>(null);

  useEffect(() => {
    setTargetFormat(defaultTarget);
    setOutput(null);
  }, [defaultTarget]);

  const selectFile = (f: File) => {
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
    setOutput(null);
    setError(null);
    const lower = f.name.toLowerCase();
    if (lower.endsWith('.bmp') || lower.endsWith('.tif') || lower.endsWith('.tiff')) {
      setUseServer(true);
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) =>
      /\.(jpe?g|png|webp|bmp|gif|tiff?)$/i.test(f.name),
    );
    if (incoming) selectFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const serverRequired = ['bmp', 'tiff', 'gif'].includes(targetFormat);
  const activeServer = useServer || serverRequired;

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    if (output?.isBlob) URL.revokeObjectURL(output.url);
    setFile(null);
    setPreview(null);
    setOutput(null);
    setError(null);
    setProgress(0);
  };

  const handleConvert = async () => {
    if (!file) return;
    setProcessing(true);
    setError(null);
    setProgress(20);
    try {
      if (!activeServer && (targetFormat === 'jpg' || targetFormat === 'png' || targetFormat === 'webp')) {
        const res = await clientConvertImage(file, targetFormat, quality, bgColor);
        setProgress(100);
        setOutput({
          url: res.url,
          filename: res.filename,
          origSize: res.originalSize,
          outSize: res.outputSize,
          reduction: res.reductionPercent,
          width: res.width,
          height: res.height,
          engine: 'browser-canvas',
          isBlob: true,
        });
        api.recordClientHistory({
          original_filename: file.name,
          tool_slug: tool.slug,
          tool_name: tool.name,
          category: 'image',
          input_size_bytes: res.originalSize,
          output_size_bytes: res.outputSize,
          reduction_percent: res.reductionPercent,
          output_filename: res.filename,
          engine: 'browser-canvas',
        });
        toast.success('Converted locally', `${res.filename} stayed in your browser.`);
      } else {
        const fd = new FormData();
        fd.append('file', file);
        fd.append('target_format', targetFormat);
        fd.append('quality', String(quality));
        fd.append('background_color', bgColor);
        fd.append('tool_slug', tool.slug);
        const res = await api.postProcess('/api/image/convert', fd, setProgress);
        setOutput({
          url: resolveApiUrl(res.download_url),
          filename: res.filename,
          origSize: res.original_size_bytes,
          outSize: res.output_size_bytes,
          reduction: res.reduction_percent,
          width: Number(res.meta?.width || 0),
          height: Number(res.meta?.height || 0),
          engine: res.engine || 'pillow',
          isBlob: false,
        });
        toast.success('Converted successfully', res.filename);
      }
    } catch (err) {
      const msg = err instanceof ApiError ? err.message : err instanceof Error ? err.message : 'Conversion failed.';
      setError(msg);
      toast.error('Conversion failed', msg);
    } finally {
      setProcessing(false);
    }
  };

  if (output) {
    return (
      <div className="surface-card overflow-hidden border-emerald-200 dark:border-emerald-500/30 animate-slide-up">
        <div className="flex flex-col gap-4 border-b border-slate-100 bg-emerald-50/50 p-5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-800 dark:bg-emerald-500/5">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 text-emerald-600 dark:text-emerald-400" />
            <div>
              <p className="text-sm font-semibold text-slate-900 dark:text-white">Conversion complete</p>
              <p className="font-mono text-xs text-slate-600 dark:text-slate-300">{output.filename}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <button onClick={() => triggerDownload(output.url, output.filename)} className="btn-primary">
              <Download className="h-4 w-4" /> Download {targetFormat.toUpperCase()}
            </button>
            <button onClick={reset} className="btn-secondary">
              <RotateCcw className="h-4 w-4" /> Convert Another
            </button>
          </div>
        </div>
        <div className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
            <p className="text-[11px] uppercase text-slate-500">Original</p>
            <p className="mt-1 font-mono text-sm font-semibold">{formatBytes(output.origSize)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
            <p className="text-[11px] uppercase text-slate-500">Converted</p>
            <p className="mt-1 font-mono text-sm font-semibold">{formatBytes(output.outSize)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
            <p className="text-[11px] uppercase text-slate-500">Size Change</p>
            <p className="mt-1 font-mono text-sm font-semibold">{formatReduction(output.reduction)}</p>
          </div>
          <div className="rounded-xl bg-slate-50 p-3 dark:bg-navy-950">
            <p className="text-[11px] uppercase text-slate-500">Engine</p>
            <p className="mt-1 text-sm font-semibold">{output.engine}</p>
          </div>
        </div>
        <div className="px-5 pb-5">
          <div className="flex items-center justify-center rounded-xl border border-slate-200 bg-[repeating-conic-gradient(#e2e8f0_0%_25%,#f8fafc_0%_50%)] bg-[length:16px_16px] p-4 dark:border-slate-700 dark:bg-[repeating-conic-gradient(#1e293b_0%_25%,#0f172a_0%_50%)]">
            <img src={output.url} alt={output.filename} className="max-h-96 rounded-lg object-contain shadow-sm" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        {!file ? (
          <Dropzone
            accept={tool.acceptAttr}
            acceptedExtensions={tool.acceptedExtensions}
            onFiles={(fs) => selectFile(fs[0])}
            onRejected={(m) => toast.error('Unsupported image', m)}
            title={`Upload an image for ${tool.name}`}
            subtitle="Runs locally in your browser by default for JPG, PNG, and WEBP. Switch to Server Engine for BMP, TIFF, or GIF."
            buttonLabel="Select Image"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div className="flex items-center gap-3">
                {preview && <img src={preview} alt="preview" className="h-12 w-12 rounded-lg object-cover border border-slate-200 dark:border-slate-700" />}
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                  <p className="font-mono text-xs text-slate-500">{formatBytes(file.size)}</p>
                </div>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">Change Image</button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-slate-500">
                  Target Format
                </label>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                  {FORMATS.map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setTargetFormat(fmt)}
                      className={cn(
                        'rounded-xl border px-3 py-2 text-sm font-semibold uppercase transition-colors',
                        targetFormat === fmt
                          ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                          : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-300',
                      )}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 rounded-xl border border-slate-200/80 bg-slate-50/70 p-4 sm:grid-cols-3 dark:border-slate-800 dark:bg-navy-950/60">
                {(targetFormat === 'jpg' || targetFormat === 'webp') && (
                  <div>
                    <label className="mb-1 flex justify-between text-xs font-semibold text-slate-700 dark:text-slate-300">
                      <span>Quality</span>
                      <span className="font-mono">{quality}%</span>
                    </label>
                    <input type="range" min={20} max={100} value={quality} onChange={(e) => setQuality(Number(e.target.value))} className="mt-2 w-full accent-indigo-600" />
                  </div>
                )}

                {targetFormat === 'jpg' && (
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                      Transparency Fill Color
                    </label>
                    <div className="flex items-center gap-2">
                      <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-9 w-11 rounded border border-slate-200" />
                      <input value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="input-field !py-1.5 font-mono text-xs" />
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Processing Mode
                  </label>
                  <button
                    type="button"
                    disabled={serverRequired}
                    onClick={() => setUseServer((v) => !v)}
                    className={cn(
                      'flex w-full items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors',
                      activeServer
                        ? 'border-slate-300 bg-white text-slate-700 dark:border-slate-700 dark:bg-navy-900 dark:text-slate-200'
                        : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300',
                    )}
                  >
                    {activeServer ? <Server className="h-3.5 w-3.5" /> : <ShieldCheck className="h-3.5 w-3.5" />}
                    {activeServer ? 'Backend Pillow Engine' : 'Browser Privacy Mode'}
                  </button>
                </div>
              </div>
            </div>

            {processing && <ProgressBar value={progress} label="Converting image..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} disabled={processing} className="btn-secondary">Reset</button>
              <button onClick={handleConvert} disabled={processing} className="btn-primary">
                <Play className="h-4 w-4" />
                {processing ? 'Converting...' : `Convert to ${targetFormat.toUpperCase()}`}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
