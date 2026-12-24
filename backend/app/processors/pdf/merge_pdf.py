from __future__ import annotations

import pymupdf
from fastapi import HTTPException

from app.processors.pdf.info_pdf import open_pdf_checked


def merge_pdfs(files: list[tuple[bytes, str]]) -> tuple[bytes, dict[str, object]]:
    """Merge multiple PDF files in the provided order."""
    if len(files) < 2:
        raise HTTPException(status_code=400, detail="Please upload at least two PDF files to merge.")

    merged = pymupdf.open()
    try:
        total_pages = 0
        for raw, name in files:
            src = open_pdf_checked(raw, name)
            try:
                merged.insert_pdf(src)
                total_pages += src.page_count
            finally:
                src.close()
        out_bytes = merged.tobytes(garbage=3, deflate=True)
        return out_bytes, {"merged_files": len(files), "page_count": total_pages}
    finally:
        merged.close()
