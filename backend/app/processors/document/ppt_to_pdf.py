from __future__ import annotations

from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import HTTPException
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from reportlab.lib import colors
from reportlab.lib.styles import ParagraphStyle
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, Table, TableStyle
from reportlab.lib.utils import ImageReader

from app.processors.document.libreoffice import convert_with_libreoffice

EMU_PER_POINT = 12700.0


def _rgb_to_hex(rgb_color) -> str | None:
    try:
        if rgb_color and rgb_color.rgb:
            return f"#{rgb_color.rgb}"
    except Exception:
        return None
    return None


def _fallback_pptx_to_pdf(pptx_bytes: bytes, filename: str) -> tuple[bytes, dict[str, object]]:
    try:
        prs = Presentation(BytesIO(pptx_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to parse PPTX file '{filename}'.") from exc

    slide_w = float(prs.slide_width) / EMU_PER_POINT
    slide_h = float(prs.slide_height) / EMU_PER_POINT
    if slide_w <= 0 or slide_h <= 0:
        slide_w, slide_h = 960.0, 540.0

    buf = BytesIO()
    c = canvas.Canvas(buf, pagesize=(slide_w, slide_h))

    for slide_idx, slide in enumerate(prs.slides):
        # Background fill
        bg_hex = None
        try:
            fill = slide.background.fill
            if fill.type == 1:  # SOLID
                bg_hex = _rgb_to_hex(fill.fore_color)
        except Exception:
            bg_hex = None

        c.setFillColor(colors.HexColor(bg_hex) if bg_hex else colors.white)
        c.rect(0, 0, slide_w, slide_h, stroke=0, fill=1)

        for shape in slide.shapes:
            x = float(shape.left or 0) / EMU_PER_POINT
            top = float(shape.top or 0) / EMU_PER_POINT
            w = float(shape.width or 0) / EMU_PER_POINT
            h = float(shape.height or 0) / EMU_PER_POINT
            y = slide_h - top - h

            if w <= 1 or h <= 1:
                continue

            # Optional shape fill
            try:
                if shape.fill and shape.fill.type == 1:
                    s_hex = _rgb_to_hex(shape.fill.fore_color)
                    if s_hex:
                        c.setFillColor(colors.HexColor(s_hex))
                        c.rect(x, y, w, h, stroke=0, fill=1)
            except Exception:
                pass

            # Picture shape
            if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                try:
                    img_stream = BytesIO(shape.image.blob)
                    c.drawImage(ImageReader(img_stream), x, y, width=w, height=h, preserveAspectRatio=True, mask="auto")
                except Exception:
                    pass
                continue

            # Table shape
            if shape.has_table:
                tbl = shape.table
                data = []
                cell_style = ParagraphStyle("FNCell", fontName="Helvetica", fontSize=9, leading=11)
                for row in tbl.rows:
                    data.append([Paragraph(escape(cell.text.strip()).replace("\n", "<br/>") or " ", cell_style) for cell in row.cells])
                if data:
                    ncols = len(data[0])
                    rl_tbl = Table(data, colWidths=[w / ncols] * ncols)
                    rl_tbl.setStyle(
                        TableStyle(
                            [
                                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef2ff")),
                                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                                ("TOPPADDING", (0, 0), (-1, -1), 3),
                                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                            ]
                        )
                    )
                    _, th = rl_tbl.wrapOn(c, w, h)
                    rl_tbl.drawOn(c, x, max(y, y + h - th))
                continue

            # Text frame
            if shape.has_text_frame:
                tf = shape.text_frame
                paras = []
                for p in tf.paragraphs:
                    text_parts = []
                    max_pt = 16.0
                    for run in p.runs:
                        if not run.text:
                            continue
                        safe = escape(run.text)
                        if run.font.size:
                            pt = float(run.font.size.pt)
                            max_pt = max(max_pt, pt)
                            safe = f'<font size="{max(8, min(pt, 54)):.0f}">{safe}</font>'
                        r_hex = _rgb_to_hex(run.font.color)
                        if r_hex:
                            safe = f'<font color="{r_hex}">{safe}</font>'
                        if run.font.bold:
                            safe = f"<b>{safe}</b>"
                        if run.font.italic:
                            safe = f"<i>{safe}</i>"
                        text_parts.append(safe)
                    joined = "".join(text_parts).strip()
                    if joined:
                        p_style = ParagraphStyle(
                            f"FNSlideP{slide_idx}",
                            fontName="Helvetica",
                            fontSize=min(max_pt, 22),
                            leading=min(max_pt * 1.28, 34),
                            textColor=colors.HexColor("#0f172a"),
                            spaceAfter=4,
                        )
                        paras.append(Paragraph(joined, p_style))

                cursor_y = y + h
                for para in paras:
                    _, ph = para.wrapOn(c, max(w - 8, 20), max(cursor_y - y + 40, 20))
                    if cursor_y - ph < 4:
                        break
                    para.drawOn(c, x + 4, cursor_y - ph)
                    cursor_y -= ph + 4

        # Subtle slide number
        c.setFillColor(colors.HexColor("#94a3b8"))
        c.setFont("Helvetica", 9)
        c.drawRightString(slide_w - 18, 12, f"{slide_idx + 1} / {len(prs.slides)}")
        c.showPage()

    if len(prs.slides) == 0:
        c.setFont("Helvetica", 14)
        c.drawString(40, slide_h - 60, "(Presentation contains no slides)")
        c.showPage()

    c.save()
    return buf.getvalue(), {"slide_count": len(prs.slides), "width_pt": round(slide_w), "height_pt": round(slide_h)}


def ppt_to_pdf(pptx_bytes: bytes, filename: str) -> tuple[bytes, str, dict[str, object], list[str]]:
    lo_pdf = convert_with_libreoffice(pptx_bytes, filename)
    if lo_pdf is not None:
        return lo_pdf, "libreoffice-headless", {"engine": "libreoffice-headless"}, [
            "Converted using LibreOffice headless for high-fidelity slide layout preservation."
        ]

    pdf_bytes, meta = _fallback_pptx_to_pdf(pptx_bytes, filename)
    notes = [
        "Converted using FileNest's built-in Python PPTX→PDF renderer (LibreOffice is not installed on this server).",
        "Preserves slide dimensions, backgrounds, text formatting, tables, and embedded images. Install LibreOffice for exact themes, SmartArt, and animations/vector shapes.",
    ]
    return pdf_bytes, "python-pptx+reportlab", meta, notes
