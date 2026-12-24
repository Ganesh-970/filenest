import React, { useEffect, useState } from 'react';
import { Download } from 'lucide-react';
import { Dropzone } from '../../components/Dropzone';
import { ErrorAlert } from '../../components/ToolLayout';
import { usePendingFiles } from '../../hooks/usePendingFiles';
import { useToast } from '../../hooks/useToast';
import { api, triggerDownload } from '../../services/api';
import { stripExtension } from '../../utils/format';

export const SvgToImageTool: React.FC = () => {
  const { consumePendingFiles } = usePendingFiles();
  const toast = useToast();
  const [svgText, setSvgText] = useState('');
  const [fileName, setFileName] = useState('vector.svg');
  const [scale, setScale] = useState<1 | 2 | 4>(2);
  const [format, setFormat] = useState<'png' | 'jpg'>('png');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [error, setError] = useState<string | null>(null);

  const loadSvgFile = async (f: File) => {
    setFileName(f.name);
    setSvgText(await f.text());
    setError(null);
  };

  useEffect(() => {
    const incoming = consumePendingFiles().find((f) => f.name.toLowerCase().endsWith('.svg'));
    if (incoming) loadSvgFile(incoming);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const previewDataUrl = svgText.trim()
    ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`
    : null;

  const handleRasterize = () => {
    if (!svgText.trim()) return;
    setError(null);
    const img = new Image();
    const blob = new Blob([svgText], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    img.onload = () => {
      const w = (img.naturalWidth || 512) * scale;
      const h = (img.naturalHeight || 512) * scale;
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        URL.revokeObjectURL(url);
        return;
      }
      if (format === 'jpg') {
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, w, h);
      }
      ctx.drawImage(img, 0, 0, w, h);
      URL.revokeObjectURL(url);
      canvas.toBlob(
        (out) => {
          if (!out) return;
          const outName = `${stripExtension(fileName)}_${scale}x.${format}`;
          const outUrl = URL.createObjectURL(out);
          triggerDownload(outUrl, outName);
          window.setTimeout(() => URL.revokeObjectURL(outUrl), 4000);
          api.recordClientHistory({
            original_filename: fileName,
            tool_slug: 'svg-to-image',
            tool_name: 'SVG to PNG / JPG',
            category: 'image',
            input_size_bytes: blob.size,
            output_size_bytes: out.size,
            output_filename: outName,
            engine: 'browser-canvas',
          });
          toast.success('Rasterized cleanly', `${w} × ${h} px exported.`);
        },
        format === 'jpg' ? 'image/jpeg' : 'image/png',
        0.95,
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError('Invalid SVG markup. Make sure the file contains a valid <svg> root element.');
    };
    img.src = url;
  };

  return (
    <div className="space-y-6">
      {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}
      <div className="surface-card p-6 space-y-5">
        <Dropzone
          accept=".svg,image/svg+xml"
          acceptedExtensions={['.svg']}
          onFiles={(fs) => loadSvgFile(fs[0])}
          title="Upload an .SVG file (or paste SVG markup below)"
          subtitle="Rendered at crisp 1×, 2×, or 4× scale locally in your browser."
          buttonLabel="Select SVG"
          size="compact"
        />

        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">SVG Markup</label>
            <textarea
              value={svgText}
              onChange={(e) => setSvgText(e.target.value)}
              placeholder='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">...</svg>'
              className="input-field h-56 resize-y font-mono text-xs leading-relaxed"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-zinc-700 dark:text-zinc-300">Live Preview</label>
            <div className="flex h-56 items-center justify-center rounded-xl border border-zinc-200 bg-[repeating-conic-gradient(#e4e4e7_0%_25%,#f4f4f5_0%_50%)] bg-[length:16px_16px] p-4 dark:border-white/[0.1] dark:bg-[repeating-conic-gradient(#1f1f26_0%_25%,#121216_0%_50%)]">
              {previewDataUrl ? (
                <img src={previewDataUrl} alt="SVG Preview" className="max-h-full max-w-full object-contain" />
              ) : (
                <span className="text-xs text-zinc-500">Preview appears here</span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-end justify-between gap-4 rounded-xl border border-zinc-200 bg-zinc-50/70 p-4 dark:border-white/[0.08] dark:bg-carbon-950/60">
          <div className="flex flex-wrap gap-4">
            <div>
              <label className="mb-1 block text-xs font-semibold">Scale</label>
              <div className="flex gap-1.5">
                {([1, 2, 4] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setScale(s)}
                    className={`rounded-lg border px-3 py-1.5 font-mono text-xs font-semibold ${
                      scale === s
                        ? 'border-zinc-950 bg-zinc-950 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-950'
                        : 'border-zinc-200 text-zinc-600 dark:border-white/[0.1] dark:text-zinc-400'
                    }`}
                  >
                    {s}×
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold">Format</label>
              <select value={format} onChange={(e) => setFormat(e.target.value as 'png' | 'jpg')} className="input-field !py-1.5">
                <option value="png">PNG (Transparent)</option>
                <option value="jpg">JPG (Solid BG)</option>
              </select>
            </div>
            {format === 'jpg' && (
              <div>
                <label className="mb-1 block text-xs font-semibold">BG Color</label>
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="h-9 w-12 rounded border border-zinc-200" />
              </div>
            )}
          </div>
          <button onClick={handleRasterize} disabled={!svgText.trim()} className="btn-primary">
            <Download className="h-4 w-4" /> Export {format.toUpperCase()} ({scale}×)
          </button>
        </div>
      </div>
    </div>
  );
};
