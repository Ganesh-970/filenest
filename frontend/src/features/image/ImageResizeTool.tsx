import React, { useEffect, useState } from 'react';
import { Download, Link2, Link2Off, Play, RotateCcw } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ProgressBar } from '../../components/ProgressBar';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, triggerDownload } from '../../services/api';
import { clientResizeImage, loadImageElement } from '../../services/clientProcessors';
import { formatBytes } from '../../utils/format';

const PRESETS = [
  { label: 'HD 720p', w: 1280, h: 720 },
  { label: 'Full HD', w: 1920, h: 1080 },
  { label: 'Square 1080', w: 1080, h: 1080 },
  { label: 'Story 9:16', w: 1080, h: 1920 },
  { label: 'Avatar 512', w: 512, h: 512 },
  { label: 'Banner 1584', w: 1584, h: 396 },
];

export const ImageResizeTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [natW, setNatW] = useState(0);
  const [natH, setNatH] = useState(0);
  const [width, setWidth] = useState<number>(0);
  const [height, setHeight] = useState<number>(0);
  const [lockAspect, setLockAspect] = useState(true);
  const [format, setFormat] = useState<'original' | 'jpg' | 'png' | 'webp'>('original');
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ url: string; filename: string; size: number; w: number; h: number } | null>(null);

  const selectFile = async (f: File) => {
    setFile(f);
    setOutput(null);
    setError(null);
    try {
      const { img, objectUrl } = await loadImageElement(f);
      setNatW(img.naturalWidth);
      setNatH(img.naturalHeight);
      setWidth(img.naturalWidth);
      setHeight(img.naturalHeight);
      URL.revokeObjectURL(objectUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read image dimensions.');
    }
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(jpe?g|png|webp|bmp|gif|tiff?)$/i.test(f.name));
    if (incoming) selectFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const updateW = (val: number) => {
    setWidth(val);
    if (lockAspect && natW > 0 && val > 0) setHeight(Math.max(1, Math.round((val / natW) * natH)));
  };

  const updateH = (val: number) => {
    setHeight(val);
    if (lockAspect && natH > 0 && val > 0) setWidth(Math.max(1, Math.round((val / natH) * natW)));
  };

  const reset = () => {
    if (output) URL.revokeObjectURL(output.url);
    setFile(null);
    setOutput(null);
    setError(null);
  };

  const handleResize = async () => {
    if (!file || width <= 0 || height <= 0) return;
    setProcessing(true);
    setError(null);
    try {
      const res = await clientResizeImage(file, width, height, lockAspect, format, 92);
      setOutput({ url: res.url, filename: res.filename, size: res.outputSize, w: res.width, h: res.height });
      api.recordClientHistory({
        original_filename: file.name,
        tool_slug: 'image-resizer',
        tool_name: 'Image Resizer',
        category: 'image',
        input_size_bytes: res.originalSize,
        output_size_bytes: res.outputSize,
        reduction_percent: res.reductionPercent,
        output_filename: res.filename,
        engine: 'browser-canvas',
      });
      toast.success('Resized locally', `${res.width} × ${res.height} px`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Resize failed.');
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
            accept="image/*"
            acceptedExtensions={['.jpg', '.jpeg', '.png', '.webp', '.gif', '.bmp']}
            onFiles={(fs) => selectFile(fs[0])}
            onRejected={(m) => toast.error('File skipped', m)}
            title="Upload an image to resize"
            subtitle="Set exact pixel dimensions or choose social & HD presets. Processed privately in your browser."
            buttonLabel="Select Image"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 dark:bg-navy-950">
              <div>
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{file.name}</p>
                <p className="font-mono text-xs text-slate-500">
                  Original: {natW} × {natH} px • {formatBytes(file.size)}
                </p>
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">Change Image</button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_auto_1fr_1fr] sm:items-end">
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Width (px)</label>
                <input type="number" min={1} max={12000} value={width || ''} onChange={(e) => updateW(Number(e.target.value))} className="input-field font-mono" />
              </div>
              <button
                type="button"
                onClick={() => setLockAspect((v) => !v)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-indigo-600 hover:bg-indigo-50 dark:border-slate-700 dark:bg-navy-950 dark:text-indigo-400"
                title={lockAspect ? 'Aspect ratio locked' : 'Aspect ratio unlocked'}
              >
                {lockAspect ? <Link2 className="h-4 w-4" /> : <Link2Off className="h-4 w-4 text-slate-400" />}
              </button>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Height (px)</label>
                <input type="number" min={1} max={12000} value={height || ''} onChange={(e) => updateH(Number(e.target.value))} className="input-field font-mono" />
              </div>
              <div>
                <label className="mb-1.5 block text-xs font-semibold text-slate-700 dark:text-slate-300">Format</label>
                <select value={format} onChange={(e) => setFormat(e.target.value as 'original' | 'jpg' | 'png' | 'webp')} className="input-field">
                  <option value="original">Keep Original</option>
                  <option value="png">PNG</option>
                  <option value="jpg">JPG</option>
                  <option value="webp">WEBP</option>
                </select>
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-500">Quick Presets</p>
              <div className="flex flex-wrap gap-2">
                {PRESETS.map((p) => (
                  <button
                    key={p.label}
                    type="button"
                    onClick={() => {
                      setWidth(p.w);
                      setHeight(p.h);
                      setLockAspect(false);
                    }}
                    className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 dark:border-slate-700 dark:bg-navy-950 dark:text-slate-300"
                  >
                    {p.label} <span className="font-mono opacity-70">{p.w}×{p.h}</span>
                  </button>
                ))}
              </div>
            </div>

            {processing && <ProgressBar indeterminate value={60} label="Resizing image..." />}

            <div className="flex justify-end gap-3">
              <button onClick={reset} className="btn-secondary"><RotateCcw className="h-4 w-4" /> Reset</button>
              <button onClick={handleResize} disabled={processing || !width || !height} className="btn-primary">
                <Play className="h-4 w-4" /> Resize Image
              </button>
            </div>

            {output && (
              <div className="space-y-4 border-t border-slate-200 pt-5 dark:border-slate-800 animate-slide-up">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Output: <span className="font-mono font-semibold">{output.w} × {output.h} px</span> •{' '}
                    <span className="font-mono">{formatBytes(output.size)}</span>
                  </p>
                  <button onClick={() => triggerDownload(output.url, output.filename)} className="btn-primary">
                    <Download className="h-4 w-4" /> Download Resized
                  </button>
                </div>
                <div className="overflow-hidden rounded-xl border border-slate-200 bg-slate-100 p-3 dark:border-slate-700 dark:bg-navy-950">
                  <img src={output.url} alt={output.filename} className="mx-auto max-h-80 rounded-lg object-contain" />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
