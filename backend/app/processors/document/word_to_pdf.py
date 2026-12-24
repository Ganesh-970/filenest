from __future__ import annotations

from io import BytesIO
from xml.sax.saxutils import escape

from docx import Document
from docx.oxml.table import CT_Tbl
from docx.oxml.text.paragraph import CT_P
from docx.table import Table
from docx.text.paragraph import Paragraph
from fastapi import HTTPException
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.platypus import (
    Image as RLImage,
    Paragraph as RLParagraph,
    SimpleDocTemplate,
    Spacer,
    Table as RLTable,
    TableStyle,
)

from app.processors.document.libreoffice import convert_with_libreoffice

_ALIGN_MAP = {
    0: TA_LEFT,
    1: TA_CENTER,
    2: TA_RIGHT,
    3: TA_JUSTIFY,
}


def _runs_to_rl_markup(para: Paragraph) -> str:
    parts: list[str] = []
    for run in para.runs:
        text = run.text
        if not text:
            continue
        safe = escape(text).replace("\n", "<br/>")
        if run.font.color and run.font.color.rgb:
            safe = f'<font color="#{run.font.color.rgb}">{safe}</font>'
        if run.bold:
            safe = f"<b>{safe}</b>"
        if run.italic:
            safe = f"<i>{safe}</i>"
        if run.underline:
            safe = f"<u>{safe}</u>"
        parts.append(safe)
    return "".join(parts)


def _extract_embedded_images(para: Paragraph, max_width: float) -> list[RLImage]:
    """Best-effort extraction of inline images inside a DOCX paragraph."""
    images: list[RLImage] = []
    ns_blip = "{http://schemas.openxmlformats.org/drawingml/2006/main}blip"
    ns_embed = "{http://schemas.openxmlformats.org/officeDocument/2006/relationships}embed"
    for blip in para._p.iter(ns_blip):
        rid = blip.get(ns_embed)
        if not rid or rid not in para.part.related_parts:
            continue
        try:
            blob = para.part.related_parts[rid].blob
            rl_img = RLImage(BytesIO(blob))
            if rl_img.drawWidth > max_width:
                scale = max_width / rl_img.drawWidth
                rl_img.drawWidth *= scale
                rl_img.drawHeight *= scale
            images.append(rl_img)
        except Exception:
            continue
    return images


def _fallback_docx_to_pdf(docx_bytes: bytes, filename: str) -> tuple[bytes, dict[str, object]]:
    try:
        doc = Document(BytesIO(docx_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to parse DOCX file '{filename}'.") from exc

    buf = BytesIO()
    page_w, page_h = A4
    margin = 0.72 * inch
    content_w = page_w - 2 * margin
    pdf = SimpleDocTemplate(
        buf,
        pagesize=(page_w, page_h),
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title=filename,
    )

    styles = getSampleStyleSheet()
    body_style = ParagraphStyle(
        "FNBody",
        parent=styles["Normal"],
        fontName="Helvetica",
        fontSize=10.5,
        leading=15,
        textColor=colors.HexColor("#1e293b"),
        spaceAfter=6,
    )
    heading_styles = {
        1: ParagraphStyle("FNH1", parent=styles["Heading1"], fontSize=20, leading=25, textColor=colors.HexColor("#0f172a"), spaceBefore=12, spaceAfter=8),
        2: ParagraphStyle("FNH2", parent=styles["Heading2"], fontSize=15, leading=20, textColor=colors.HexColor("#1e293b"), spaceBefore=10, spaceAfter=6),
        3: ParagraphStyle("FNH3", parent=styles["Heading3"], fontSize=12.5, leading=17, textColor=colors.HexColor("#334155"), spaceBefore=8, spaceAfter=4),
        4: ParagraphStyle("FNH4", parent=styles["Heading4"], fontSize=11, leading=15, textColor=colors.HexColor("#475569"), spaceBefore=6, spaceAfter=3),
    }

    story = []
    para_count = 0
    table_count = 0

    for child in doc.element.body.iterchildren():
        if isinstance(child, CT_P):
            para = Paragraph(child, doc)
            imgs = _extract_embedded_images(para, content_w)
            markup = _runs_to_rl_markup(para).strip()
            style_name = (para.style.name if para.style else "").lower()

            if markup:
                para_count += 1
                if style_name.startswith("heading"):
                    level = 1
                    for digit in ("1", "2", "3", "4"):
                        if digit in style_name:
                            level = int(digit)
                            break
                    story.append(RLParagraph(markup, heading_styles[level]))
                elif "title" in style_name:
                    story.append(RLParagraph(markup, heading_styles[1]))
                elif "list" in style_name:
                    bullet_style = ParagraphStyle(
                        "FNBullet",
                        parent=body_style,
                        leftIndent=18,
                        bulletIndent=6,
                    )
                    story.append(RLParagraph(f"• {markup}", bullet_style))
                else:
                    align = _ALIGN_MAP.get(int(para.alignment) if para.alignment is not None else 0, TA_LEFT)
                    pstyle = body_style if align == TA_LEFT else ParagraphStyle("FNAlign", parent=body_style, alignment=align)
                    story.append(RLParagraph(markup, pstyle))
            for img in imgs:
                story.append(img)
                story.append(Spacer(1, 6))
        elif isinstance(child, CT_Tbl):
            tbl = Table(child, doc)
            rows_data = []
            max_cols = 0
            for row in tbl.rows:
                cells = [RLParagraph(escape(cell.text.strip()).replace("\n", "<br/>") or " ", body_style) for cell in row.cells]
                max_cols = max(max_cols, len(cells))
                rows_data.append(cells)
            if rows_data and max_cols > 0:
                table_count += 1
                col_w = content_w / max_cols
                rl_tbl = RLTable(rows_data, colWidths=[col_w] * max_cols, repeatRows=1)
                rl_tbl.setStyle(
                    TableStyle(
                        [
                            ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#eef2ff")),
                            ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#1e293b")),
                            ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                            ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                            ("VALIGN", (0, 0), (-1, -1), "TOP"),
                            ("TOPPADDING", (0, 0), (-1, -1), 5),
                            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                            ("LEFTPADDING", (0, 0), (-1, -1), 6),
                            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                        ]
                    )
                )
                story.append(Spacer(1, 4))
                story.append(rl_tbl)
                story.append(Spacer(1, 8))

    if not story:
        story.append(RLParagraph("(Empty document)", body_style))

    pdf.build(story)
    return buf.getvalue(), {"paragraphs": para_count, "tables": table_count}


def word_to_pdf(docx_bytes: bytes, filename: str) -> tuple[bytes, str, dict[str, object], list[str]]:
    lo_pdf = convert_with_libreoffice(docx_bytes, filename)
    if lo_pdf is not None:
        return lo_pdf, "libreoffice-headless", {"engine": "libreoffice-headless"}, [
            "Converted using LibreOffice headless for high-fidelity layout preservation."
        ]

    pdf_bytes, meta = _fallback_docx_to_pdf(docx_bytes, filename)
    notes = [
        "Converted using FileNest's built-in Python DOCX→PDF renderer (LibreOffice is not installed on this server).",
        "Preserves headings, paragraphs, inline styles, lists, tables, and embedded images. Install LibreOffice for exact Word pagination and custom fonts.",
    ]
    return pdf_bytes, "python-docx+reportlab", meta, notes
