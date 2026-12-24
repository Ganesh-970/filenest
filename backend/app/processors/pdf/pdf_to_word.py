from __future__ import annotations

from io import BytesIO

import pymupdf
from docx import Document
from docx.shared import Pt, RGBColor

from app.processors.pdf.info_pdf import open_pdf_checked


def pdf_to_word(pdf_bytes: bytes, filename: str) -> tuple[bytes, dict[str, object], list[str]]:
    """Extract PDF text blocks with basic heading/bold/italic formatting into an editable DOCX."""
    pdf_doc = open_pdf_checked(pdf_bytes, filename)
    word_doc = Document()
    notes = [
        "Text extraction preserves headings, paragraphs, bold/italic styles, and approximate font sizes.",
        "Complex multi-column layouts, vector drawings, scanned images (OCR), and exact pagination may differ from the original PDF.",
    ]

    extracted_paragraphs = 0
    total_chars = 0
    try:
        for page_idx, page in enumerate(pdf_doc):
            if page_idx > 0:
                word_doc.add_page_break()

            page_dict = page.get_text("dict")
            blocks = page_dict.get("blocks", [])
            # Estimate median body font size on this page for heading detection
            sizes = []
            for block in blocks:
                if block.get("type") != 0:
                    continue
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        txt = span.get("text", "").strip()
                        if txt:
                            sizes.append(float(span.get("size", 11.0)))
            body_size = sorted(sizes)[len(sizes) // 2] if sizes else 11.0

            for block in blocks:
                if block.get("type") != 0:
                    continue
                block_text_parts = []
                max_span_size = 0.0
                spans_flat = []
                for line in block.get("lines", []):
                    for span in line.get("spans", []):
                        raw_text = span.get("text", "")
                        if raw_text:
                            spans_flat.append(span)
                            block_text_parts.append(raw_text)
                            max_span_size = max(max_span_size, float(span.get("size", 11.0)))
                    if line.get("spans"):
                        spans_flat.append({"text": " ", "size": body_size, "flags": 0, "color": 0})
                        block_text_parts.append(" ")

                full_text = "".join(block_text_parts).strip()
                if not full_text:
                    continue
                total_chars += len(full_text)
                extracted_paragraphs += 1

                if len(full_text) < 120 and max_span_size >= body_size * 1.35:
                    level = 1 if max_span_size >= body_size * 1.65 else 2
                    word_doc.add_heading(full_text, level=level)
                    continue

                para = word_doc.add_paragraph()
                for span in spans_flat:
                    txt = span.get("text", "")
                    if not txt:
                        continue
                    run = para.add_run(txt)
                    flags = int(span.get("flags", 0))
                    # PyMuPDF font flags: bit 1 = italic, bit 4 = bold
                    if flags & 16:
                        run.bold = True
                    if flags & 2:
                        run.italic = True
                    size = float(span.get("size", 11.0))
                    if 6.0 <= size <= 48.0:
                        run.font.size = Pt(round(size, 1))
                    color_int = span.get("color", 0)
                    if isinstance(color_int, int) and color_int != 0:
                        r = (color_int >> 16) & 0xFF
                        g = (color_int >> 8) & 0xFF
                        b = color_int & 0xFF
                        run.font.color.rgb = RGBColor(r, g, b)

        page_count = pdf_doc.page_count
    finally:
        pdf_doc.close()

    if total_chars == 0:
        word_doc.add_paragraph(
            "[No selectable text was found in this PDF. It may contain scanned page images.]"
        )
        notes.insert(
            0,
            "Warning: This PDF appears to contain little or no selectable text (it may be scanned images). OCR is not enabled.",
        )

    out_buf = BytesIO()
    word_doc.save(out_buf)
    return out_buf.getvalue(), {
        "page_count": page_count,
        "paragraphs_extracted": extracted_paragraphs,
        "char_count": total_chars,
    }, notes
