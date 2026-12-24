import React, { useEffect, useState } from 'react';
import { Download, FlipHorizontal2, FlipVertical2, RotateCcw, RotateCw } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, triggerDownload } from '../../services/api';
import { loadImageElement } from '../../services/clientProcessors';
import { stripExtension } from '../../utils/format';

export const ImageEditorTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [file, setFile] = useState<File | null>(null);
  const [srcUrl, setSrcUrl] = useState<string | null>(null);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [saturation, setSaturation] = useState(100);
  const [grayscale, setGrayscale] = useState(0);
  const [sepia, setSepia] = useState(0);
  const [blur, setBlur] = useState(0);
  const [rotate, setRotate] = useState(0);
  const [flipH, setFlipH] = useState(false);
  const [flipV, setFlipV] = useState(false);
  const [format, setFormat] = useState<'png' | 'jpg' | 'webp'>('png');
  const [error, setError] = useState<string | null>(null);

  const selectFile = (f: File) => {
    if (srcUrl) URL.revokeObjectURL(srcUrl);
    setFile(f);
    setSrcUrl(URL.createObjectURL(f));
    setError(null);
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => /\.(jpe?g|png|webp)$/i.test(f.name));
    if (incoming) selectFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetAdjustments = () => {
    setBrightness(100);
    setContrast(100);
    setSaturation(100);
    setGrayscale(0);
    setSepia(0);
    setBlur(0);
    setRotate(0);
    setFlipH(false);
    setFlipV(false);
  };

  const filterCss = `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturation}%) grayscale(${grayscale}%) sepia(${sepia}%) blur(${blur}px)`;

  const handleExport = async () => {
    if (!file) return;
    setError(null);
    try {
      const { img, objectUrl } = await loadImageElement(file);
      const swap = rotate % 180 !== 0;
      const cw = swap ? img.naturalHeight : img.naturalWidth;
      const ch = swap ? img.naturalWidth : img.naturalHeight;
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas unavailable');
      if (format === 'jpg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
      }
      ctx.filter = filterCss;
      ctx.translate(cw / 2, ch / 2);
      ctx.rotate((rotate * Math.PI) / 180);
      ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
      ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
      URL.revokeObjectURL(objectUrl);

      const mime = format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
      canvas.toBlob(
        (blob) => {
          if (!blob) return;
          const outName = `${stripExtension(file.name)}_edited.${format}`;
          const url = URL.createObjectURL(blob);
          triggerDownload(url, outName);
          window.setTimeout(() => URL.revokeObjectURL(url), 4000);
          api.recordClientHistory({
            original_filename: file.name,
            tool_slug: 'image-editor',
            tool_name: 'Image Filters & Rotate',
            category: 'image',
            input_size_bytes: file.size,
            output_size_bytes: blob.size,
            output_filename: outName,
            engine: 'browser-canvas',
          });
          toast.success('Image exported', `${outName} downloaded privately.`);
        },
        mime,
        0.92,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export failed.');
    }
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
            title="Upload an image to adjust, filter & rotate"
            subtitle="100% browser-based — your photos never leave your device."
            buttonLabel="Select Image"
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
            <div className="flex flex-col gap-3 lg:col-span-3">
              <div className="flex h-[380px] items-center justify-center overflow-hidden rounded-xl border border-zinc-200 bg-zinc-100 p-4 dark:border-white/[0.08] dark:bg-carbon-950">
                <img
                  src={srcUrl}
                  alt="Edited preview"
                  style={{
                    filter: filterCss,
                    transform: `rotate(${rotate}deg) scaleX(${flipH ? -1 : 1}) scaleY(${flipV ? -1 : 1})`,
                  }}
                  className="max-h-full max-w-full rounded-lg object-contain transition-transform duration-300 ease-bounce"
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={() => setRotate((r) => (r - 90 + 360) % 360)} className="btn-secondary !px-3 !py-1.5 text-xs">
                  <RotateCcw className="h-3.5 w-3.5" /> −90°
                </button>
                <button type="button" onClick={() => setRotate((r) => (r + 90) % 360)} className="btn-secondary !px-3 !py-1.5 text-xs">
                  <RotateCw className="h-3.5 w-3.5" /> +90°
                </button>
                <button type="button" onClick={() => setFlipH((v) => !v)} className="btn-secondary !px-3 !py-1.5 text-xs">
                  <FlipHorizontal2 className="h-3.5 w-3.5" /> Flip H
                </button>
                <button type="button" onClick={() => setFlipV((v) => !v)} className="btn-secondary !px-3 !py-1.5 text-xs">
                  <FlipVertical2 className="h-3.5 w-3.5" /> Flip V
                </button>
                <button type="button" onClick={() => { setFile(null); setSrcUrl(null); }} className="btn-ghost ml-auto text-xs">
                  Change Image
                </button>
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-4 lg:col-span-2">
              <div className="space-y-3.5">
                {[
                  { label: 'Brightness', val: brightness, set: setBrightness, min: 30, max: 200, unit: '%' },
                  { label: 'Contrast', val: contrast, set: setContrast, min: 30, max: 200, unit: '%' },
                  { label: 'Saturation', val: saturation, set: setSaturation, min: 0, max: 220, unit: '%' },
                  { label: 'Grayscale', val: grayscale, set: setGrayscale, min: 0, max: 100, unit: '%' },
                  { label: 'Sepia', val: sepia, set: setSepia, min: 0, max: 100, unit: '%' },
                  { label: 'Blur', val: blur, set: setBlur, min: 0, max: 12, unit: 'px' },
                ].map((c) => (
                  <div key={c.label}>
                    <div className="mb-1 flex justify-between text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      <span>{c.label}</span>
                      <span className="font-mono text-zinc-500">{c.val}{c.unit}</span>
                    </div>
                    <input
                      type="range"
                      min={c.min}
                      max={c.max}
                      value={c.val}
                      onChange={(e) => c.set(Number(e.target.value))}
                      className="w-full accent-accent-500"
                    />
                  </div>
                ))}

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Export Format</label>
                  <select value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg' | 'webp')} className="input-field !py-2">
                    <option value="png">PNG (Lossless)</option>
                    <option value="jpg">JPG (Compact)</option>
                    <option value="webp">WEBP (Modern)</option>
                  </select>
                </div>
              </div>

              <div className="flex gap-2 pt-2">
                <button type="button" onClick={resetAdjustments} className="btn-secondary flex-1 text-xs">
                  Reset
                </button>
                <button type="button" onClick={handleExport} className="btn-primary flex-1 text-xs">
                  <Download className="h-4 w-4" /> Export Image
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
