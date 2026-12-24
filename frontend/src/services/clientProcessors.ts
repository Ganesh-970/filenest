/**
 * Browser-side Privacy Mode image processing using HTML5 Canvas API.
 * Files stay entirely on the user's device — zero upload required.
 */
import { stripExtension } from '../utils/format';

export interface ClientImageOutput {
  blob: Blob;
  url: string;
  filename: string;
  mimeType: string;
  originalSize: number;
  outputSize: number;
  reductionPercent: number;
  width: number;
  height: number;
  originalWidth: number;
  originalHeight: number;
}

const MIME_EXT: Record<string, { mime: string; ext: string }> = {
  jpg: { mime: 'image/jpeg', ext: '.jpg' },
  jpeg: { mime: 'image/jpeg', ext: '.jpg' },
  png: { mime: 'image/png', ext: '.png' },
  webp: { mime: 'image/webp', ext: '.webp' },
};

export function loadImageElement(file: File): Promise<{ img: HTMLImageElement; objectUrl: string }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, objectUrl });
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode this image in the browser. Try Server Engine mode for TIFF/BMP formats.'));
    };
    img.src = objectUrl;
  });
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (!blob) reject(new Error('Browser failed to encode the output image.'));
        else resolve(blob);
      },
      mime,
      mime === 'image/png' ? undefined : Math.max(0.05, Math.min(1, quality / 100)),
    );
  });
}

function calcReduction(orig: number, out: number): number {
  if (orig <= 0) return 0;
  return Number((((orig - out) / orig) * 100).toFixed(1));
}

export async function clientConvertImage(
  file: File,
  targetFormat: 'jpg' | 'png' | 'webp',
  quality = 90,
  backgroundColor = '#ffffff',
): Promise<ClientImageOutput> {
  const { img, objectUrl } = await loadImageElement(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    if (targetFormat === 'jpg') {
      ctx.fillStyle = backgroundColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const info = MIME_EXT[targetFormat];
    const blob = await canvasToBlob(canvas, info.mime, quality);
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: `${stripExtension(file.name)}${info.ext}`,
      mimeType: info.mime,
      originalSize: file.size,
      outputSize: blob.size,
      reductionPercent: calcReduction(file.size, blob.size),
      width: canvas.width,
      height: canvas.height,
      originalWidth: img.naturalWidth,
      originalHeight: img.naturalHeight,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function clientCompressImage(
  file: File,
  quality = 75,
  outputFormat: 'original' | 'jpg' | 'webp' | 'png' = 'original',
): Promise<ClientImageOutput & { keptOriginal: boolean }> {
  const { img, objectUrl } = await loadImageElement(file);
  try {
    let target: 'jpg' | 'webp' | 'png' = 'jpg';
    if (outputFormat === 'original') {
      if (file.type === 'image/webp') target = 'webp';
      else if (file.type === 'image/png') target = 'png';
      else target = 'jpg';
    } else {
      target = outputFormat;
    }

    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    if (target === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0);
    const info = MIME_EXT[target];
    const blob = await canvasToBlob(canvas, info.mime, quality);

    if (outputFormat === 'original' && blob.size >= file.size) {
      return {
        blob: file,
        url: URL.createObjectURL(file),
        filename: `${stripExtension(file.name)}_compressed${info.ext}`,
        mimeType: file.type || info.mime,
        originalSize: file.size,
        outputSize: file.size,
        reductionPercent: 0,
        width: canvas.width,
        height: canvas.height,
        originalWidth: img.naturalWidth,
        originalHeight: img.naturalHeight,
        keptOriginal: true,
      };
    }

    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: `${stripExtension(file.name)}_compressed${info.ext}`,
      mimeType: info.mime,
      originalSize: file.size,
      outputSize: blob.size,
      reductionPercent: calcReduction(file.size, blob.size),
      width: canvas.width,
      height: canvas.height,
      originalWidth: img.naturalWidth,
      originalHeight: img.naturalHeight,
      keptOriginal: false,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function clientResizeImage(
  file: File,
  width: number | null,
  height: number | null,
  maintainAspect = true,
  outputFormat: 'original' | 'jpg' | 'png' | 'webp' = 'original',
  quality = 90,
): Promise<ClientImageOutput> {
  const { img, objectUrl } = await loadImageElement(file);
  try {
    const ow = img.naturalWidth;
    const oh = img.naturalHeight;
    let nw = ow;
    let nh = oh;
    if (maintainAspect) {
      if (width && height) {
        const r = Math.min(width / ow, height / oh);
        nw = Math.max(1, Math.round(ow * r));
        nh = Math.max(1, Math.round(oh * r));
      } else if (width) {
        nw = Math.max(1, Math.round(width));
        nh = Math.max(1, Math.round(oh * (nw / ow)));
      } else if (height) {
        nh = Math.max(1, Math.round(height));
        nw = Math.max(1, Math.round(ow * (nh / oh)));
      }
    } else {
      nw = Math.max(1, Math.round(width || ow));
      nh = Math.max(1, Math.round(height || oh));
    }

    let target: 'jpg' | 'png' | 'webp' = 'png';
    if (outputFormat === 'original') {
      if (file.type === 'image/jpeg') target = 'jpg';
      else if (file.type === 'image/webp') target = 'webp';
      else target = 'png';
    } else {
      target = outputFormat;
    }

    const canvas = document.createElement('canvas');
    canvas.width = nw;
    canvas.height = nh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (target === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, nw, nh);
    }
    ctx.drawImage(img, 0, 0, nw, nh);
    const info = MIME_EXT[target];
    const blob = await canvasToBlob(canvas, info.mime, quality);
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: `${stripExtension(file.name)}_${nw}x${nh}${info.ext}`,
      mimeType: info.mime,
      originalSize: file.size,
      outputSize: blob.size,
      reductionPercent: calcReduction(file.size, blob.size),
      width: nw,
      height: nh,
      originalWidth: ow,
      originalHeight: oh,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export async function clientCropImage(
  file: File,
  crop: { x: number; y: number; width: number; height: number },
  outputFormat: 'original' | 'jpg' | 'png' | 'webp' = 'original',
  quality = 92,
): Promise<ClientImageOutput> {
  const { img, objectUrl } = await loadImageElement(file);
  try {
    const sx = Math.max(0, Math.round(crop.x));
    const sy = Math.max(0, Math.round(crop.y));
    const sw = Math.max(1, Math.min(Math.round(crop.width), img.naturalWidth - sx));
    const sh = Math.max(1, Math.min(Math.round(crop.height), img.naturalHeight - sy));

    let target: 'jpg' | 'png' | 'webp' = 'png';
    if (outputFormat === 'original') {
      if (file.type === 'image/jpeg') target = 'jpg';
      else if (file.type === 'image/webp') target = 'webp';
      else target = 'png';
    } else {
      target = outputFormat;
    }

    const canvas = document.createElement('canvas');
    canvas.width = sw;
    canvas.height = sh;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context is unavailable.');
    if (target === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, sw, sh);
    }
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
    const info = MIME_EXT[target];
    const blob = await canvasToBlob(canvas, info.mime, quality);
    return {
      blob,
      url: URL.createObjectURL(blob),
      filename: `${stripExtension(file.name)}_cropped${info.ext}`,
      mimeType: info.mime,
      originalSize: file.size,
      outputSize: blob.size,
      reductionPercent: calcReduction(file.size, blob.size),
      width: sw,
      height: sh,
      originalWidth: img.naturalWidth,
      originalHeight: img.naturalHeight,
    };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
