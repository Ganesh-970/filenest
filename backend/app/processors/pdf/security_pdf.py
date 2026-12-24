from __future__ import annotations

import pymupdf
from fastapi import HTTPException

from app.processors.pdf.info_pdf import open_pdf_checked


def protect_pdf(
    pdf_bytes: bytes,
    filename: str,
    *,
    user_password: str,
    owner_password: str = "",
) -> tuple[bytes, dict[str, object]]:
    """Encrypt a PDF with AES-256 password protection."""
    user_pw = (user_password or "").strip()
    if len(user_pw) < 3:
        raise HTTPException(status_code=400, detail="Please enter a password of at least 3 characters.")
    owner_pw = (owner_password or "").strip() or user_pw

    doc = open_pdf_checked(pdf_bytes, filename)
    try:
        perms = (
            pymupdf.PDF_PERM_PRINT
            | pymupdf.PDF_PERM_COPY
            | pymupdf.PDF_PERM_ACCESSIBILITY
        )
        out_bytes = doc.tobytes(
            garbage=3,
            deflate=True,
            encryption=pymupdf.PDF_ENCRYPT_AES_256,
            user_pw=user_pw,
            owner_pw=owner_pw,
            permissions=perms,
        )
        return out_bytes, {
            "page_count": doc.page_count,
            "encryption": "AES-256",
        }
    finally:
        doc.close()


def unlock_pdf(
    pdf_bytes: bytes,
    filename: str,
    *,
    password: str,
) -> tuple[bytes, dict[str, object]]:
    """Remove password encryption from a PDF when given the correct password."""
    try:
        doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Unable to read PDF '{filename}'.") from exc

    try:
        was_encrypted = bool(doc.needs_pass or doc.is_encrypted)
        if doc.needs_pass:
            if not password:
                raise HTTPException(
                    status_code=400,
                    detail="This PDF is password-protected. Please enter its current password.",
                )
            ok = doc.authenticate(password)
            if not ok:
                raise HTTPException(
                    status_code=400,
                    detail="Incorrect password. Please double-check the PDF password and try again.",
                )
        out_bytes = doc.tobytes(garbage=3, deflate=True, encryption=pymupdf.PDF_ENCRYPT_NONE)
        return out_bytes, {
            "page_count": doc.page_count,
            "was_encrypted": was_encrypted,
        }
    finally:
        doc.close()
