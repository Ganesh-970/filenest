from __future__ import annotations

from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps

FORMAT_MAP: dict[str, tuple[str, str, str]] = {
    "jpg": ("JPEG", "image/jpeg", ".jpg"),
    "jpeg": ("JPEG", "image/jpeg", ".jpg"),
    "png": ("PNG", "image/png", ".png"),
    "webp": ("WEBP", "image/webp", ".webp"),
    "bmp": ("BMP", "image/bmp", ".bmp"),
    "tiff": ("TIFF", "image/tiff", ".tiff"),
    "tif": ("TIFF", "image/tiff", ".tiff"),
    "gif": ("GIF", "image/gif", ".gif"),
}


def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    cleaned = (hex_color or "#ffffff").strip().lstrip("#")
    if len(cleaned) == 3:
        cleaned = "".join(c * 2 for c in cleaned)
    if len(cleaned) != 6:
        return (255, 255, 255)
    try:
        return (int(cleaned[0:2], 16), int(cleaned[2:4], 16), int(cleaned[4:6], 16))
    except ValueError:
        return (255, 255, 255)


def _open_oriented(image_bytes: bytes, filename: str) -> Image.Image:
    try:
        img = Image.open(BytesIO(image_bytes))
        img.load()
        return ImageOps.exif_transpose(img)
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to decode image '{filename}'. Please upload a valid image file.",
        ) from exc


def _flatten_alpha(img: Image.Image, bg_hex: str = "#ffffff") -> Image.Image:
    if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
        rgba = img.convert("RGBA")
        bg = Image.new("RGB", rgba.size, _hex_to_rgb(bg_hex))
        bg.paste(rgba, mask=rgba.split()[-1])
        return bg
    if img.mode != "RGB":
        return img.convert("RGB")
    return img


def _encode_image(img: Image.Image, target_format: str, quality: int, bg_hex: str) -> tuple[bytes, str, str]:
    key = target_format.lower().strip().lstrip(".")
    if key not in FORMAT_MAP:
        raise HTTPException(status_code=400, detail=f"Unsupported output image format '{target_format}'.")

    pil_fmt, mime, ext = FORMAT_MAP[key]
    q = max(1, min(int(quality), 100))
    buf = BytesIO()

    if pil_fmt == "JPEG":
        rgb = _flatten_alpha(img, bg_hex)
        rgb.save(buf, format="JPEG", quality=q, optimize=True, progressive=True)
    elif pil_fmt == "WEBP":
        save_img = img.convert("RGBA") if img.mode in ("RGBA", "LA", "P") else img.convert("RGB")
        save_img.save(buf, format="WEBP", quality=q, method=4)
    elif pil_fmt == "PNG":
        save_img = img if img.mode in ("RGBA", "LA", "RGB", "L", "P") else img.convert("RGBA")
        save_img.save(buf, format="PNG", optimize=True, compress_level=9)
    elif pil_fmt == "BMP":
        _flatten_alpha(img, bg_hex).save(buf, format="BMP")
    elif pil_fmt == "TIFF":
        save_img = img if img.mode in ("RGBA", "RGB", "L") else img.convert("RGB")
        save_img.save(buf, format="TIFF", compression="tiff_deflate")
    elif pil_fmt == "GIF":
        save_img = img.convert("P", palette=Image.Palette.ADAPTIVE, colors=256)
        save_img.save(buf, format="GIF", optimize=True)

    return buf.getvalue(), mime, ext


def convert_image(
    image_bytes: bytes,
    filename: str,
    *,
    target_format: str,
    quality: int = 90,
    background_color: str = "#ffffff",
) -> tuple[bytes, str, str, dict[str, object]]:
    img = _open_oriented(image_bytes, filename)
    out_bytes, mime, ext = _encode_image(img, target_format, quality, background_color)
    return out_bytes, mime, ext, {
        "width": img.width,
        "height": img.height,
        "source_format": img.format,
        "target_format": ext.lstrip(".").upper(),
        "quality": quality,
    }


def compress_image(
    image_bytes: bytes,
    filename: str,
    *,
    quality: int = 75,
    output_format: str = "original",
) -> tuple[bytes, str, str, dict[str, object], list[str]]:
    img = _open_oriented(image_bytes, filename)
    orig_fmt = (img.format or "JPEG").lower()
    target = orig_fmt if output_format == "original" else output_format.lower()
    if target not in FORMAT_MAP:
        target = "jpeg"

    notes: list[str] = []
    q = max(10, min(int(quality), 98))

    if target == "png":
        # True lossy PNG compression via palette quantization when quality < 92
        buf = BytesIO()
        if q < 92:
            colors = max(16, min(256, int(256 * (q / 95.0))))
            if img.mode in ("RGBA", "LA") or "transparency" in img.info:
                quant = img.convert("RGBA").quantize(colors=colors, method=Image.Quantize.FASTOCTREE)
            else:
                quant = img.convert("RGB").quantize(colors=colors, method=Image.Quantize.MEDIANCUT)
            quant.save(buf, format="PNG", optimize=True, compress_level=9)
            notes.append(f"Applied adaptive {colors}-color palette quantization for smaller PNG output.")
        else:
            img.save(buf, format="PNG", optimize=True, compress_level=9)
        out_bytes = buf.getvalue()
        mime, ext = "image/png", ".png"
    else:
        out_bytes, mime, ext = _encode_image(img, target, q, "#ffffff")

    kept_original = False
    if output_format == "original" and len(out_bytes) >= len(image_bytes):
        # Keep original bytes if re-encoding didn't shrink it
        out_bytes = image_bytes
        kept_original = True
        notes.append("Image is already well-compressed at this quality; kept original to avoid increasing size.")

    return out_bytes, mime, ext, {
        "width": img.width,
        "height": img.height,
        "quality": q,
        "format": ext.lstrip(".").upper(),
        "kept_original": kept_original,
    }, notes


def resize_image(
    image_bytes: bytes,
    filename: str,
    *,
    width: int | None = None,
    height: int | None = None,
    maintain_aspect: bool = True,
    output_format: str = "original",
    quality: int = 90,
) -> tuple[bytes, str, str, dict[str, object]]:
    img = _open_oriented(image_bytes, filename)
    orig_w, orig_h = img.size

    if (width is None or width <= 0) and (height is None or height <= 0):
        raise HTTPException(status_code=400, detail="Please specify a positive target width or height.")

    if maintain_aspect:
        if width and height:
            ratio = min(width / orig_w, height / orig_h)
            new_w = max(1, round(orig_w * ratio))
            new_h = max(1, round(orig_h * ratio))
        elif width:
            new_w = max(1, int(width))
            new_h = max(1, round(orig_h * (new_w / orig_w)))
        else:
            new_h = max(1, int(height or orig_h))
            new_w = max(1, round(orig_w * (new_h / orig_h)))
    else:
        new_w = max(1, int(width or orig_w))
        new_h = max(1, int(height or orig_h))

    if new_w > 12000 or new_h > 12000:
        raise HTTPException(status_code=400, detail="Target dimensions cannot exceed 12,000 × 12,000 pixels.")

    resized = img.resize((new_w, new_h), Image.Resampling.LANCZOS)
    orig_fmt = (img.format or "PNG").lower()
    target = orig_fmt if output_format == "original" else output_format
    if target not in FORMAT_MAP:
        target = "png"
    out_bytes, mime, ext = _encode_image(resized, target, quality, "#ffffff")

    return out_bytes, mime, ext, {
        "original_width": orig_w,
        "original_height": orig_h,
        "width": new_w,
        "height": new_h,
        "format": ext.lstrip(".").upper(),
    }


def crop_image(
    image_bytes: bytes,
    filename: str,
    *,
    x: int,
    y: int,
    width: int,
    height: int,
    output_format: str = "original",
    quality: int = 92,
) -> tuple[bytes, str, str, dict[str, object]]:
    img = _open_oriented(image_bytes, filename)
    orig_w, orig_h = img.size

    left = max(0, min(int(x), orig_w - 1))
    top = max(0, min(int(y), orig_h - 1))
    right = max(left + 1, min(left + int(width), orig_w))
    bottom = max(top + 1, min(top + int(height), orig_h))

    if width <= 0 or height <= 0:
        raise HTTPException(status_code=400, detail="Crop width and height must be positive.")

    cropped = img.crop((left, top, right, bottom))
    orig_fmt = (img.format or "PNG").lower()
    target = orig_fmt if output_format == "original" else output_format
    if target not in FORMAT_MAP:
        target = "png"
    out_bytes, mime, ext = _encode_image(cropped, target, quality, "#ffffff")

    return out_bytes, mime, ext, {
        "original_width": orig_w,
        "original_height": orig_h,
        "crop_box": {"x": left, "y": top, "width": right - left, "height": bottom - top},
        "width": cropped.width,
        "height": cropped.height,
        "format": ext.lstrip(".").upper(),
    }
