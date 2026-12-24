from __future__ import annotations

from io import BytesIO

import pymupdf
from fastapi import HTTPException
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas

from app.processors.pdf.info_pdf import open_pdf_checked, parse_page_selection


def _make_watermark_page(
    width: float,
    height: float,
    text: str,
    opacity: float,
    font_size: int,
    position: str,
    rotation: float,
    color_hex: str,
) -> bytes:
    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=(width, height))
    try:
        color = HexColor(color_hex if color_hex.startswith("#") else f"#{color_hex}")
    except Exception:
        color = HexColor("#4f46e5")

    c.setFillColor(color)
    c.setFillAlpha(max(0.05, min(opacity, 1.0)))
    font_name = "Helvetica-Bold"
    c.setFont(font_name, font_size)

    pos = (position or "center").lower().strip()
    margin = max(36.0, font_size)

    if pos == "tile":
        step_x = max(180.0, len(text) * font_size * 0.72)
        step_y = max(140.0, font_size * 3.8)
        y = 40.0
        while y < height + step_y:
            x = 20.0
            while x < width + step_x:
                c.saveState()
                c.translate(x, y)
                c.rotate(rotation)
                c.drawCentredString(0, 0, text)
                c.restoreState()
                x += step_x
            y += step_y
    else:
        coords = {
            "center": (width / 2.0, height / 2.0),
            "top-left": (margin + len(text) * font_size * 0.25, height - margin),
            "top-right": (width - margin - len(text) * font_size * 0.25, height - margin),
            "bottom-left": (margin + len(text) * font_size * 0.25, margin),
            "bottom-right": (width - margin - len(text) * font_size * 0.25, margin),
        }
        x, y = coords.get(pos, (width / 2.0, height / 2.0))
        c.saveState()
        c.translate(x, y)
        c.rotate(rotation)
        c.drawCentredString(0, -font_size * 0.3, text)
        c.restoreState()

    c.showPage()
    c.save()
    return buf.getvalue()


def watermark_pdf(
    pdf_bytes: bytes,
    filename: str,
    *,
    text: str,
    opacity: float = 0.28,
    font_size: int = 44,
    position: str = "center",
    rotation: float = 45.0,
    color_hex: str = "#4f46e5",
    pages_spec: str | None = None,
) -> tuple[bytes, dict[str, object]]:
    """Overlay a configurable text watermark onto selected pages of a PDF."""
    clean_text = (text or "").strip()
    if not clean_text:
        raise HTTPException(status_code=400, detail="Please enter watermark text.")
    if len(clean_text) > 120:
        raise HTTPException(status_code=400, detail="Watermark text must be 120 characters or fewer.")

    clamped_size = max(8, min(int(font_size), 160))
    clamped_opacity = max(0.05, min(float(opacity), 1.0))

    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        target_indices = parse_page_selection(pages_spec, doc.page_count)
        wm_cache: dict[tuple[int, int], bytes] = {}
        for idx in target_indices:
            page = doc[idx]
            rect = page.rect
            key = (round(rect.width), round(rect.height))
            if key not in wm_cache:
                wm_cache[key] = _make_watermark_page(
                    rect.width,
                    rect.height,
                    clean_text,
                    clamped_opacity,
                    clamped_size,
                    position,
                    rotation,
                    color_hex,
                )
            wm_doc = pymupdf.open(stream=wm_cache[key], filetype="pdf")
            try:
                page.show_pdf_page(rect, wm_doc, 0, overlay=True)
            finally:
                wm_doc.close()

        out_bytes = doc.tobytes(garbage=3, deflate=True)
        return out_bytes, {
            "page_count": doc.page_count,
            "watermarked_pages": len(target_indices),
            "position": position,
            "opacity": clamped_opacity,
        }
    finally:
        doc.close()
