from __future__ import annotations

from io import BytesIO

from fastapi import HTTPException
from PIL import Image, ImageOps
from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas


PAGE_SIZES = {
    "a4": A4,
    "letter": LETTER,
}


def images_to_pdf(
    images: list[tuple[bytes, str]],
    *,
    page_size: str = "a4",
    orientation: str = "auto",
    margin_pt: float = 24.0,
) -> tuple[bytes, dict[str, object]]:
    """Convert one or more images into a single multi-page PDF."""
    if not images:
        raise HTTPException(status_code=400, detail="Please upload at least one image.")

    margin = max(0.0, min(float(margin_pt), 100.0))
    size_key = (page_size or "a4").lower()
    orient = (orientation or "auto").lower()

    buf = BytesIO()
    c = canvas.Canvas(buf)

    for raw_bytes, name in images:
        try:
            with Image.open(BytesIO(raw_bytes)) as img:
                img = ImageOps.exif_transpose(img)
                if img.mode in ("RGBA", "LA", "P"):
                    bg = Image.new("RGB", img.size, (255, 255, 255))
                    rgba = img.convert("RGBA")
                    bg.paste(rgba, mask=rgba.split()[-1])
                    rgb = bg
                else:
                    rgb = img.convert("RGB")
                iw, ih = rgb.size
                img_buf = BytesIO()
                rgb.save(img_buf, format="JPEG", quality=92, optimize=True)
                img_buf.seek(0)
        except Exception as exc:
            raise HTTPException(
                status_code=400,
                detail=f"Could not decode image '{name}'. Please ensure it is a valid image file.",
            ) from exc

        if size_key == "fit":
            # Match page directly to image aspect at 96 DPI (+ margin on both sides)
            pw = (iw * 72.0 / 96.0) + margin * 2
            ph = (ih * 72.0 / 96.0) + margin * 2
        else:
            base = PAGE_SIZES.get(size_key, A4)
            if orient == "landscape":
                pw, ph = landscape(base)
            elif orient == "portrait":
                pw, ph = base
            else:
                pw, ph = landscape(base) if iw > ih else base

        c.setPageSize((pw, ph))
        avail_w = max(pw - margin * 2, 10.0)
        avail_h = max(ph - margin * 2, 10.0)
        scale = min(avail_w / iw, avail_h / ih)
        draw_w = iw * scale
        draw_h = ih * scale
        x = (pw - draw_w) / 2.0
        y = (ph - draw_h) / 2.0

        c.drawImage(ImageReader(img_buf), x, y, width=draw_w, height=draw_h, preserveAspectRatio=True)
        c.showPage()

    c.save()
    return buf.getvalue(), {"page_count": len(images), "page_size": size_key, "orientation": orient}
