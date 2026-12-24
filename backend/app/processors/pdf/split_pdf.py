from __future__ import annotations

import zipfile
from io import BytesIO

import pymupdf

from app.core.security import safe_stem
from app.processors.pdf.info_pdf import open_pdf_checked, parse_range_groups


def split_pdf(
    pdf_bytes: bytes,
    filename: str,
    *,
    mode: str = "all",
    ranges_spec: str = "",
) -> tuple[bytes, str, str, dict[str, object]]:
    """Split a PDF into individual pages or custom page ranges."""
    stem = safe_stem(filename, "document")
    src = open_pdf_checked(pdf_bytes, filename)
    try:
        total = src.page_count
        if mode == "ranges":
            groups = parse_range_groups(ranges_spec, total)
        else:
            groups = [(f"page_{i + 1:03d}", [i]) for i in range(total)]

        if len(groups) == 1:
            label, pages = groups[0]
            out_doc = pymupdf.open()
            try:
                for p in pages:
                    out_doc.insert_pdf(src, from_page=p, to_page=p)
                out_bytes = out_doc.tobytes(garbage=3, deflate=True)
            finally:
                out_doc.close()
            return out_bytes, f"{stem}_{label}.pdf", "application/pdf", {
                "source_pages": total,
                "output_files": 1,
                "mode": mode,
                "is_zip": False,
            }

        zip_buf = BytesIO()
        with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for label, pages in groups:
                out_doc = pymupdf.open()
                try:
                    for p in pages:
                        out_doc.insert_pdf(src, from_page=p, to_page=p)
                    zf.writestr(f"{stem}_{label}.pdf", out_doc.tobytes(garbage=3, deflate=True))
                finally:
                    out_doc.close()

        return zip_buf.getvalue(), f"{stem}_split.zip", "application/zip", {
            "source_pages": total,
            "output_files": len(groups),
            "mode": mode,
            "is_zip": True,
        }
    finally:
        src.close()
