from __future__ import annotations

import zipfile
from io import BytesIO

import pytest
from fastapi import HTTPException

from app.core.security import validate_magic_bytes
from tests.conftest import make_docx_bytes, make_image_bytes, make_pdf_bytes


def test_validate_magic_bytes_accepts_valid_formats():
    validate_magic_bytes(make_pdf_bytes(1), ".pdf")
    validate_magic_bytes(make_image_bytes("PNG", (16, 16)), ".png")
    validate_magic_bytes(make_image_bytes("JPEG", (16, 16)), ".jpg")
    validate_magic_bytes(make_image_bytes("WEBP", (16, 16)), ".webp")
    validate_magic_bytes(make_image_bytes("GIF", (16, 16)), ".gif")
    validate_magic_bytes(make_image_bytes("BMP", (16, 16)), ".bmp")
    validate_magic_bytes(make_image_bytes("TIFF", (16, 16)), ".tiff")
    validate_magic_bytes(make_docx_bytes(), ".docx")
    validate_magic_bytes(b"Plain UTF-8 markdown\n# Heading", ".md")

    zip_buf = BytesIO()
    with zipfile.ZipFile(zip_buf, "w") as zf:
        zf.writestr("note.txt", b"hello")
    validate_magic_bytes(zip_buf.getvalue(), ".zip")


@pytest.mark.parametrize(
    ("ext", "payload"),
    [
        (".pdf", b"not a pdf"),
        (".png", b"\xff\xd8\xff\xe0not png"),
        (".jpg", b"\x89PNG\r\n\x1a\nnot jpg"),
        (".webp", b"RIFF0000XXXX"),
        (".gif", b"GIF00a"),
        (".bmp", b"XXnotbmp"),
        (".tiff", b"XXnot_tiff"),
        (".docx", b"PK\x03\x04corrupt_zip"),
        (".zip", b"not a zip archive"),
        (".txt", b"binary\x00content"),
    ],
)
def test_validate_magic_bytes_rejects_spoofed_or_corrupt_payloads(ext, payload):
    with pytest.raises(HTTPException) as exc_info:
        validate_magic_bytes(payload, ext)
    assert exc_info.value.status_code == 400


def test_validate_magic_bytes_rejects_empty_bytes():
    with pytest.raises(HTTPException) as exc_info:
        validate_magic_bytes(b"", ".pdf")
    assert exc_info.value.status_code == 400
    assert "empty" in exc_info.value.detail.lower()
