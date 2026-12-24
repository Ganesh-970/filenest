from __future__ import annotations

import json

from fastapi import HTTPException

from app.processors.pdf.info_pdf import open_pdf_checked


def rotate_pdf(
    pdf_bytes: bytes,
    filename: str,
    *,
    rotations_json: str = "",
    global_angle: int = 0,
) -> tuple[bytes, dict[str, object]]:
    """Rotate selected or all pages in a PDF.

    rotations_json maps 1-based page number strings to additive rotation degrees (multiple of 90).
    """
    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        rotated_count = 0
        if rotations_json and rotations_json.strip():
            try:
                mapping = json.loads(rotations_json)
            except json.JSONDecodeError as exc:
                raise HTTPException(status_code=400, detail="Invalid page rotation map.") from exc
            if not isinstance(mapping, dict):
                raise HTTPException(status_code=400, detail="Rotation map must be a JSON object.")
            for page_str, deg_val in mapping.items():
                try:
                    page_idx = int(page_str) - 1
                    deg = int(deg_val)
                except (ValueError, TypeError) as exc:
                    raise HTTPException(status_code=400, detail="Invalid page number or angle.") from exc
                if page_idx < 0 or page_idx >= doc.page_count:
                    raise HTTPException(
                        status_code=400,
                        detail=f"Page {page_idx + 1} is out of bounds for this PDF.",
                    )
                if deg % 90 != 0:
                    raise HTTPException(status_code=400, detail="Rotation angles must be multiples of 90.")
                if deg % 360 != 0:
                    page = doc[page_idx]
                    page.set_rotation((page.rotation + deg) % 360)
                    rotated_count += 1
        else:
            if global_angle % 90 != 0:
                raise HTTPException(status_code=400, detail="Rotation angle must be a multiple of 90.")
            for page in doc:
                if global_angle % 360 != 0:
                    page.set_rotation((page.rotation + global_angle) % 360)
                    rotated_count += 1

        out_bytes = doc.tobytes(garbage=3, deflate=True)
        return out_bytes, {"page_count": doc.page_count, "rotated_pages": rotated_count}
    finally:
        doc.close()
