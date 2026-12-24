import React, { useEffect, useRef, useState } from 'react';
import { Download, Play, RotateCcw } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, triggerDownload } from '../../services/api';
import { clientCropImage } from '../../services/clientProcessors';
import { cn } from '../../utils/cn';
import { formatBytes } from '../../utils/format';

interface RectNorm {
  x: number;
  y: number;
  w: number;
  h: number;
}

const RATIOS: Array<{ label: string; value: number | null }> = [
  { label: 'Free', value: null },
  { label: '1:1', value: 1 },
  { label: '16:9', value: 16 / 9 },
  { label: '4:3', value: 4 / 3 },
  { label: '3:2', value: 3 / 2 },
  { label: '9:16', value: 9 / 16 },
];

export const ImageCropTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const imgRef = useRef<HTMLImageElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [natSize, setNatSize] = useState({ w: 0, h: 0 });
  const [crop, setCrop] = useState<RectNorm>({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
  const [ratio, setRatio] = useState<number | null>(null);
  const [dragMode, setDragMode] = useState<null | { type: 'move' | 'se'; startX: number; startY: number; startCrop: RectNorm }>(null);
  const [error, setError] = useState<string | null>(null);
  const [output, setOutput] = useState<{ url: string; filename: string; size: number; w: number; h: number } | null>(null);

  const selectFile = (f: File) => {
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    if (output) URL.revokeObjectURL(output.url);
    setFile(f);
    setSrcUrl(URL.createObjectURL(f));
    setCrop({ x: 0.1, y: 0.1, w: 0.8, h: 0.8 });
    setOutput(null);
    setError(null);
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(jpe?g|png|webp)$/i.test(f.name));
    if (incoming) selectFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyAspect = (r: number | null) => {
    setRatio(r);
    if (!r || natSize.w === 0 || natSize.h === 0) return;
    const imgAspect = natSize.w / natSize.h;
    const normRatio = r / imgAspect;
    let w = 0.75;
    let h = w / normRatio;
    if (h > 0.85) {
      h = 0.85;
      w = h * normRatio;
    }
    w = Math.min(0.95, Math.max(0.1, w));
    h = Math.min(0.95, Math.max(0.1, h));
    setCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
  };

  useEffect(() => {
    if (!dragMode) return;
    const onMove = (e: PointerEvent) => {
      const box = containerRef.current?.getBoundingClientRect();
      if (!box || box.width === 0 || box.height === 0) return;
      const dx = (e.clientX - dragMode.startX) / box.width;
      const dy = (e.clientY - dragMode.startY) / box.height;
      const sc = dragMode.startCrop;
      if (dragMode.type === 'move') {
        const nx = Math.max(0, Math.min(1 - sc.w, sc.x + dx));
        const ny = Math.max(0, Math.min(1 - sc.h, sc.y + dy));
        setCrop({ ...sc, x: nx, y: ny });
      } else {
        let nw = Math.max(0.08, Math.min(1 - sc.x, sc.w + dx));
        let nh = Math.max(0.08, Math.min(1 - sc.y, sc.h + dy));
        if (ratio && natSize.w > 0 && natSize.h > 0) {
          const normRatio = ratio / (natSize.w / natSize.h);
          nh = nw / normRatio;
          if (sc.y + nh > 1) {
            nh = 1 - sc.y;
            nw = nh * normRatio;
          }
        }
        setCrop({ x: sc.x, y: sc.y, w: nw, h: nh });
      }
    };
    const onUp = () => setDragMode(null);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    return () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [dragMode, ratio, natSize]);

  const handleCrop = async () => {
    if (!file || natSize.w === 0) return;
    setError(null);
    try {
      const pxCrop = {
        x: Math.round(crop.x * natSize.w),
        y: Math.round(crop.y * natSize.h),
        width: Math.round(crop.w * natSize.w),
        height: Math.round(crop.h * natSize.h),
      };
      const res = await clientCropImage(file, pxCrop, 'original', 92);
      setOutput({ url: res.url, filename: res.filename, size: res.outputSize, w: res.width, h: res.height });
      api.recordClientHistory({
        original_filename: file.name,
        tool_slug: 'image-cropper',
        tool_name: 'Image Cropper',
        category: 'image',
        input_size_bytes: res.originalSize,
        output_size_bytes: res.outputSize,
        reduction_percent: res.reductionPercent,
        output_filename: res.filename,
        engine: 'browser-canvas',
      });
      toast.success('Image cropped', `${res.width} × ${res.height} px`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Crop failed.');
    }
  };

  const reset = () => {
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    if (output) URL.revokeObjectURL(output.url);
    setFile(null);
    setSrcUrl(null);
    setOutput(null);
    setError(null);
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-6">
        {!file || !srcUrl ? (
          <Dropzone
            accept="image/jpeg,image/png,image/webp"
            acceptedExtensions={['.jpg', '.jpeg', '.png', '.webp']}
            onFiles={(fs) => selectFile(fs[0])}
            onRejected={(m) => toast.error('File skipped', m)}
            title="Upload an image to crop"
            subtitle="Drag the crop frame or corner handle interactively. Runs privately in your browser."
            buttonLabel="Select Image"
          />
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-2">
                {RATIOS.map((r) => (
                  <button
                    key={r.label}
                    type="button"
                    onClick={() => applyAspect(r.value)}
                    className={cn(
                      'rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors',
                      ratio === r.value
                        ? 'border-indigo-500 bg-indigo-50 text-indigo-700 dark:bg-indigo-500/15 dark:text-indigo-300'
                        : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300',
                    )}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
              <button onClick={reset} className="btn-secondary !py-1.5 !px-3 text-xs">Change Image</button>
            </div>

            <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-100 p-4 dark:border-slate-700 dark:bg-navy-950">
              <div ref={containerRef} className="relative inline-block max-w-full touch-none select-none overflow-hidden rounded-lg">
                <img
                  ref={imgRef}
                  src={srcUrl}
                  alt="Crop source"
                  onLoad={(e) => setNatSize({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
                  className="block max-h-[420px] max-w-full object-contain pointer-events-none"
                />
                {/* Selection box */}
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDragMode({ type: 'move', startX: e.clientX, startY: e.clientY, startCrop: crop });
                  }}
                  style={{
                    left: `${crop.x * 100}%`,
                    top: `${crop.y * 100}%`,
                    width: `${crop.w * 100}%`,
                    height: `${crop.h * 100}%`,
                    boxShadow: '0 0 0 9999px rgba(15, 23, 42, 0.52)',
                  }}
                  className="absolute cursor-move border-2 border-white"
                >
                  <div className="grid h-full w-full grid-cols-3 grid-rows-3 pointer-events-none">
                    {Array.from({ length: 9 }).map((_, idx) => (
                      <div key={idx} className="border border-white/25" />
                    ))}
                  </div>
                  <div
                    onPointerDown={(e) => {
                      e.stopPropagation();
                      setDragMode({ type: 'se', startX: e.clientX, startY: e.clientY, startCrop: crop });
                    }}
                    className="absolute -bottom-2 -right-2 h-4 w-4 cursor-nwse-resize rounded-sm border-2 border-indigo-600 bg-white shadow"
                    title="Drag to resize crop region"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="font-mono text-xs text-slate-500">
                Crop: {Math.round(crop.w * natSize.w)} × {Math.round(crop.h * natSize.h)} px (from {natSize.w} × {natSize.h})
              </p>
              <div className="flex gap-2">
                <button onClick={reset} className="btn-secondary"><RotateCcw className="h-4 w-4" /> Reset</button>
                <button onClick={handleCrop} className="btn-primary"><Play className="h-4 w-4" /> Crop Image</button>
              </div>
            </div>

            {output && (
              <div className="space-y-3 border-t border-slate-200 pt-5 dark:border-slate-800 animate-slide-up">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    Cropped: <span className="font-mono font-semibold">{output.w} × {output.h} px</span> • {formatBytes(output.size)}
                  </p>
                  <button onClick={() => triggerDownload(output.url, output.filename)} className="btn-primary">
                    <Download className="h-4 w-4" /> Download Cropped
                  </button>
                </div>
                <div className="flex justify-center rounded-xl border border-slate-200 bg-slate-100 p-3 dark:border-slate-700 dark:bg-navy-950">
                  <img src={output.url} alt={output.filename} className="max-h-72 rounded-lg object-contain" />
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};
