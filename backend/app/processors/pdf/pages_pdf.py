from __future__ import annotations

from io import BytesIO

import pymupdf
from fastapi import HTTPException
from reportlab.lib.colors import HexColor
from reportlab.pdfgen import canvas

from app.processors.pdf.info_pdf import open_pdf_checked, parse_page_selection


def add_page_numbers(
    pdf_bytes: bytes,
    filename: str,
    *,
    position: str = "bottom-center",
    fmt: str = "n_of_total",
    font_size: int = 10,
    start_number: int = 1,
    margin_pt: float = 28.0,
    color_hex: str = "#475569",
) -> tuple[bytes, dict[str, object]]:
    """Overlay page numbers onto every page of a PDF."""
    doc = open_pdf_checked(pdf_bytes, filename)
    clamped_size = max(6, min(int(font_size), 32))
    clamped_margin = max(10.0, min(float(margin_pt), 96.0))
    start = max(1, int(start_number))
    pos = (position or "bottom-center").lower().strip()

    try:
        color = HexColor(color_hex if color_hex.startswith("#") else f"#{color_hex}")
    except Exception:
        color = HexColor("#475569")

    try:
        total = doc.page_count
        display_total = start + total - 1
        for idx in range(total):
            page = doc[idx]
            rect = page.rect
            pw, ph = rect.width, rect.height
            num = start + idx

            if fmt == "simple":
                label = str(num)
            elif fmt == "page_n":
                label = f"Page {num}"
            elif fmt == "page_n_of_total":
                label = f"Page {num} of {display_total}"
            else:
                label = f"{num} / {display_total}"

            buf = BytesIO()
            c = canvas.Canvas(buf, pagesize=(pw, ph))
            c.setFillColor(color)
            c.setFont("Helvetica", clamped_size)

            y = ph - clamped_margin - clamped_size * 0.6 if pos.startswith("top") else clamped_margin
            if pos.endswith("left"):
                c.drawString(clamped_margin, y, label)
            elif pos.endswith("right"):
                c.drawRightString(pw - clamped_margin, y, label)
            else:
                c.drawCentredString(pw / 2.0, y, label)

            c.showPage()
            c.save()

            overlay_doc = pymupdf.open(stream=buf.getvalue(), filetype="pdf")
            try:
                page.show_pdf_page(rect, overlay_doc, 0, overlay=True)
            finally:
                overlay_doc.close()

        out_bytes = doc.tobytes(garbage=3, deflate=True)
        return out_bytes, {"page_count": total, "position": pos, "format": fmt}
    finally:
        doc.close()


def extract_or_delete_pages(
    pdf_bytes: bytes,
    filename: str,
    *,
    pages_spec: str,
    mode: str = "extract",
) -> tuple[bytes, dict[str, object]]:
    """Extract selected pages into one PDF, or remove selected pages from the PDF."""
    src = open_pdf_checked(pdf_bytes, filename)
    try:
        total = src.page_count
        chosen = parse_page_selection(pages_spec, total)
        if mode == "delete":
            chosen_set = set(chosen)
            keep = [i for i in range(total) if i not in chosen_set]
            if not keep:
                raise HTTPException(
                    status_code=400,
                    detail="Cannot delete every page of the PDF. Leave at least 1 page.",
                )
        else:
            keep = chosen

        src.select(keep)
        out_bytes = src.tobytes(garbage=3, deflate=True)
        return out_bytes, {
            "source_pages": total,
            "output_pages": len(keep),
            "mode": mode,
        }
    finally:
        src.close()
