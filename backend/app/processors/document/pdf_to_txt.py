from __future__ import annotations

from app.processors.pdf.info_pdf import open_pdf_checked


def pdf_to_txt(
    pdf_bytes: bytes,
    filename: str,
    *,
    include_page_markers: bool = True,
) -> tuple[str, dict[str, object]]:
    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        chunks: list[str] = []
        for idx, page in enumerate(doc):
            page_text = page.get_text("text").strip()
            if include_page_markers:
                chunks.append(f"--- Page {idx + 1} ---\n{page_text}" if page_text else f"--- Page {idx + 1} ---\n[No extractable text]")
            elif page_text:
                chunks.append(page_text)
        full_text = "\n\n".join(chunks)
        words = len(full_text.split())
        return full_text, {"page_count": doc.page_count, "char_count": len(full_text), "word_count": words}
    finally:
        doc.close()
