from __future__ import annotations

from io import BytesIO
from xml.sax.saxutils import escape

from fastapi import HTTPException
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, LETTER, landscape
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer


def txt_to_pdf(
    text_content: str,
    *,
    title: str = "Document",
    font_size: int = 11,
    page_size: str = "a4",
    orientation: str = "portrait",
    monospace: bool = False,
) -> tuple[bytes, dict[str, object]]:
    if not text_content or not text_content.strip():
        raise HTTPException(status_code=400, detail="Text content is empty. Please upload a non-empty file or enter text.")

    base = LETTER if page_size.lower() == "letter" else A4
    size = landscape(base) if orientation.lower() == "landscape" else base
    fsize = max(7, min(int(font_size), 24))
    margin = 0.7 * inch

    buf = BytesIO()
    doc = SimpleDocTemplate(
        buf,
        pagesize=size,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=margin,
        bottomMargin=margin,
        title=title,
    )
    style = ParagraphStyle(
        "FNPlainText",
        fontName="Courier" if monospace else "Helvetica",
        fontSize=fsize,
        leading=fsize * 1.45,
        textColor=colors.HexColor("#0f172a"),
        spaceAfter=4,
    )

    story = []
    paragraphs = text_content.replace("\r\n", "\n").replace("\r", "\n").split("\n\n")
    for block in paragraphs:
        if not block.strip():
            story.append(Spacer(1, fsize * 0.8))
            continue
        safe = escape(block).replace("\n", "<br/>").replace("  ", "&nbsp;&nbsp;")
        story.append(Paragraph(safe, style))
        story.append(Spacer(1, 2))

    doc.build(story)
    return buf.getvalue(), {"char_count": len(text_content), "line_count": text_content.count("\n") + 1}
