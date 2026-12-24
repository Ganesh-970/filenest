from __future__ import annotations

import base64

import pymupdf
from fastapi import HTTPException


def open_pdf_checked(pdf_bytes: bytes, filename: str = "document.pdf") -> pymupdf.Document:
    """Open a PDF with PyMuPDF and raise clean HTTP errors for corrupt/encrypted files."""
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise HTTPException(
            status_code=400,
            detail=f"Unable to read PDF '{filename}': the file may be corrupted or invalid.",
        ) from exc
    if doc.needs_pass:
        doc.close()
        raise HTTPException(
            status_code=400,
            detail=f"PDF '{filename}' is password-protected. Please unlock it before processing.",
        )
    if doc.page_count == 0:
        doc.close()
        raise HTTPException(status_code=400, detail=f"PDF '{filename}' contains no pages.")
    return doc


def parse_page_selection(selection: str | None, total_pages: int) -> list[int]:
    """Parse 1-based page selection like '1-3, 5, 7-9' into sorted unique 0-based indices.

    Returns all pages if selection is blank or 'all'.
    """
    if not selection or not selection.strip() or selection.strip().lower() == "all":
        return list(range(total_pages))

    indices: list[int] = []
    seen: set[int] = set()
    for part in selection.split(","):
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            bounds = token.split("-", 1)
            try:
                start = int(bounds[0].strip())
                end = int(bounds[1].strip())
            except ValueError as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid page range '{token}'. Use formats like '1-3, 5, 7-9'.",
                ) from exc
            if start < 1 or end < 1 or start > total_pages or end > total_pages or start > end:
                raise HTTPException(
                    status_code=400,
                    detail=f"Page range '{token}' is out of bounds for a {total_pages}-page PDF.",
                )
            for p in range(start - 1, end):
                if p not in seen:
                    seen.add(p)
                    indices.append(p)
        else:
            try:
                page_num = int(token)
            except ValueError as exc:
                raise HTTPException(
                    status_code=400,
                    detail=f"Invalid page number '{token}'. Use formats like '1-3, 5, 7-9'.",
                ) from exc
            if page_num < 1 or page_num > total_pages:
                raise HTTPException(
                    status_code=400,
                    detail=f"Page {page_num} is out of bounds for a {total_pages}-page PDF.",
                )
            if (page_num - 1) not in seen:
                seen.add(page_num - 1)
                indices.append(page_num - 1)

    if not indices:
        raise HTTPException(status_code=400, detail="No valid pages were selected.")
    return indices


def parse_range_groups(ranges_str: str, total_pages: int) -> list[tuple[str, list[int]]]:
    """Parse split groups like '1-2, 3-5, 6' into named groups of 0-based page indices."""
    if not ranges_str or not ranges_str.strip():
        raise HTTPException(
            status_code=400,
            detail="Please provide at least one page range (for example: '1-2, 3-4, 5').",
        )
    groups: list[tuple[str, list[int]]] = []
    for part in ranges_str.split(","):
        token = part.strip()
        if not token:
            continue
        if "-" in token:
            bounds = token.split("-", 1)
            try:
                start = int(bounds[0].strip())
                end = int(bounds[1].strip())
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"Invalid range '{token}'.") from exc
            if start < 1 or end < 1 or start > total_pages or end > total_pages or start > end:
                raise HTTPException(
                    status_code=400,
                    detail=f"Range '{token}' is outside pages 1-{total_pages}.",
                )
            groups.append((f"pages_{start}-{end}", list(range(start - 1, end))))
        else:
            try:
                p = int(token)
            except ValueError as exc:
                raise HTTPException(status_code=400, detail=f"Invalid page number '{token}'.") from exc
            if p < 1 or p > total_pages:
                raise HTTPException(
                    status_code=400,
                    detail=f"Page {p} is outside pages 1-{total_pages}.",
                )
            groups.append((f"page_{p}", [p - 1]))
    if not groups:
        raise HTTPException(status_code=400, detail="No valid split ranges provided.")
    return groups


def inspect_pdf_thumbnails(
    pdf_bytes: bytes,
    filename: str = "document.pdf",
    max_pages: int = 40,
    thumb_width: int = 260,
) -> dict[str, object]:
    """Return PDF metadata and base64 JPEG thumbnails for interactive page editors."""
    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        total = doc.page_count
        render_count = min(total, max_pages)
        pages = []
        for idx in range(render_count):
            page = doc[idx]
            rect = page.rect
            scale = max(0.1, min(1.0, thumb_width / max(rect.width, 1.0)))
            pix = page.get_pixmap(matrix=pymupdf.Matrix(scale, scale), alpha=False)
            jpeg_bytes = pix.tobytes("jpeg", jpg_quality=72)
            pages.append(
                {
                    "page": idx + 1,
                    "width": round(rect.width, 1),
                    "height": round(rect.height, 1),
                    "rotation": int(page.rotation),
                    "thumbnail": f"data:image/jpeg;base64,{base64.b64encode(jpeg_bytes).decode('ascii')}",
                }
            )
        return {
            "filename": filename,
            "page_count": total,
            "thumbnails_rendered": render_count,
            "truncated": total > max_pages,
            "size_bytes": len(pdf_bytes),
            "pages": pages,
        }
    finally:
        doc.close()
