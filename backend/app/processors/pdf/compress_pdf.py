from __future__ import annotations

from io import BytesIO

import pymupdf
from PIL import Image

from app.processors.pdf.info_pdf import open_pdf_checked

COMPRESSION_PROFILES = {
    "low": {"max_dim": 2200, "jpeg_quality": 85},
    "medium": {"max_dim": 1500, "jpeg_quality": 68},
    "high": {"max_dim": 1000, "jpeg_quality": 48},
}


def compress_pdf(
    pdf_bytes: bytes,
    filename: str,
    *,
    level: str = "medium",
) -> tuple[bytes, dict[str, object], list[str]]:
    """Compress a PDF by deflating streams, removing unused objects, and downsampling embedded raster images."""
    profile_key = level.lower().strip()
    if profile_key not in COMPRESSION_PROFILES:
        profile_key = "medium"
    profile = COMPRESSION_PROFILES[profile_key]
    max_dim = profile["max_dim"]
    jpeg_quality = profile["jpeg_quality"]

    doc = open_pdf_checked(pdf_bytes, filename)
    notes: list[str] = []
    images_recompressed = 0
    seen_xrefs: set[int] = set()

    try:
        # Remove unused metadata bloat when medium/high
        if profile_key == "high":
            doc.set_metadata({})

        for page in doc:
            for img_info in page.get_images(full=True):
                xref = img_info[0]
                if xref in seen_xrefs or xref <= 0:
                    continue
                seen_xrefs.add(xref)
                try:
                    extracted = doc.extract_image(xref)
                except Exception:
                    continue
                if not extracted or "image" not in extracted:
                    continue
                orig_img_bytes = extracted["image"]
                ext = (extracted.get("ext") or "").lower()
                # Skip tiny icons or masks
                width = int(extracted.get("width", 0))
                height = int(extracted.get("height", 0))
                if width < 64 or height < 64 or len(orig_img_bytes) < 4096:
                    continue
                # Skip images with smask transparency unless already jpeg
                smask = int(img_info[1] or 0)
                if smask > 0 and ext != "jpeg":
                    continue
                try:
                    with Image.open(BytesIO(orig_img_bytes)) as pil_img:
                        rgb = pil_img.convert("RGB")
                        if max(rgb.size) > max_dim:
                            rgb.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
                        out_buf = BytesIO()
                        rgb.save(out_buf, format="JPEG", quality=jpeg_quality, optimize=True)
                        new_img_bytes = out_buf.getvalue()
                        if len(new_img_bytes) < len(orig_img_bytes):
                            page.replace_image(xref, stream=new_img_bytes)
                            images_recompressed += 1
                except Exception:
                    continue

        candidate = doc.tobytes(
            garbage=4,
            deflate=True,
            deflate_images=True,
            deflate_fonts=True,
            clean=True,
        )
        page_count = doc.page_count
    finally:
        doc.close()

    kept_original = False
    final_bytes = candidate
    if len(candidate) >= len(pdf_bytes):
        final_bytes = pdf_bytes
        kept_original = True
        notes.append(
            "This PDF is already well-optimized — keeping the original file so it does not grow larger."
        )
    elif images_recompressed == 0:
        notes.append("No large raster images found; size reduction came from stream compression and cleanup.")
    else:
        notes.append(f"Recompressed {images_recompressed} embedded image(s) at '{profile_key}' level.")

    return final_bytes, {
        "level": profile_key,
        "page_count": page_count,
        "images_recompressed": images_recompressed,
        "kept_original": kept_original,
    }, notes
