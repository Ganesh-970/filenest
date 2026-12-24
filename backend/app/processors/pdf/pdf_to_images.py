from __future__ import annotations

import zipfile
from io import BytesIO

import pymupdf

from app.core.security import safe_stem
from app.processors.pdf.info_pdf import open_pdf_checked, parse_page_selection


def pdf_to_images(
    pdf_bytes: bytes,
    filename: str,
    *,
    image_format: str = "png",
    dpi: int = 150,
    pages_spec: str | None = None,
) -> tuple[bytes, str, str, dict[str, object]]:
    """Render selected PDF pages to PNG or JPEG. Returns single image or ZIP bytes."""
    fmt = image_format.lower().strip()
    if fmt == "jpeg":
        fmt = "jpg"
    if fmt not in {"png", "jpg"}:
        fmt = "png"

    clamped_dpi = max(72, min(int(dpi), 300))
    scale = clamped_dpi / 72.0
    stem = safe_stem(filename, "page")

    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        selected = parse_page_selection(pages_spec, doc.page_count)
        matrix = pymupdf.Matrix(scale, scale)

        if len(selected) == 1:
            idx = selected[0]
            pix = doc[idx].get_pixmap(matrix=matrix, alpha=False)
            if fmt == "png":
                out_bytes = pix.tobytes("png")
                mime = "image/png"
            else:
                out_bytes = pix.tobytes("jpeg", jpg_quality=90)
                mime = "image/jpeg"
            out_name = f"{stem}_page_{idx + 1}.{fmt}"
            return out_bytes, out_name, mime, {
                "page_count": doc.page_count,
                "exported_pages": 1,
                "format": fmt,
                "dpi": clamped_dpi,
                "is_zip": False,
            }

        zip_buf = BytesIO()
        with zipfile.ZipFile(zip_buf, mode="w", compression=zipfile.ZIP_DEFLATED) as zf:
            for idx in selected:
                pix = doc[idx].get_pixmap(matrix=matrix, alpha=False)
                img_bytes = pix.tobytes("png") if fmt == "png" else pix.tobytes("jpeg", jpg_quality=90)
                zf.writestr(f"{stem}_page_{idx + 1:03d}.{fmt}", img_bytes)
        out_name = f"{stem}_images.zip"
        return zip_buf.getvalue(), out_name, "application/zip", {
            "page_count": doc.page_count,
            "exported_pages": len(selected),
            "format": fmt,
            "dpi": clamped_dpi,
            "is_zip": True,
        }
    finally:
        doc.close()
