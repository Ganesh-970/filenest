from __future__ import annotations

import json

from fastapi import HTTPException

from app.processors.pdf.info_pdf import open_pdf_checked


def reorder_pdf(
    pdf_bytes: bytes,
    filename: str,
    order_json: str,
) -> tuple[bytes, dict[str, object]]:
    """Reorder (and optionally drop) PDF pages according to a 1-based page order list."""
    try:
        order = json.loads(order_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail="Invalid page order specification.") from exc

    if not isinstance(order, list) or not order:
        raise HTTPException(status_code=400, detail="Page order must be a non-empty list of page numbers.")

    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        zero_based: list[int] = []
        for item in order:
            try:
                num = int(item)
            except (ValueError, TypeError) as exc:
                raise HTTPException(status_code=400, detail=f"Invalid page number '{item}'.") from exc
            if num < 1 or num > doc.page_count:
                raise HTTPException(
                    status_code=400,
                    detail=f"Page {num} is out of range (1-{doc.page_count}).",
                )
            zero_based.append(num - 1)

        original_count = doc.page_count
        doc.select(zero_based)
        out_bytes = doc.tobytes(garbage=3, deflate=True)
        return out_bytes, {
            "original_pages": original_count,
            "output_pages": len(zero_based),
            "removed_pages": max(0, original_count - len(set(zero_based))),
        }
    finally:
        doc.close()
