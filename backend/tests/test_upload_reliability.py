from __future__ import annotations

import asyncio
import zipfile
from concurrent.futures import ThreadPoolExecutor
from io import BytesIO

import pytest
from fastapi import HTTPException

from app.core.config import get_settings
from app.core.security import read_streamed_bytes
from app.core.storage import temp_workspace
from tests.conftest import make_image_bytes, make_pdf_bytes


class _CountingUpload:
    def __init__(self, chunks: list[bytes], filename: str = "stream.bin"):
        self._chunks = list(chunks)
        self.filename = filename
        self.reads = 0

    async def read(self, _size: int = -1) -> bytes:
        self.reads += 1
        if not self._chunks:
            return b""
        return self._chunks.pop(0)


def test_streamed_upload_size_limit_aborts_early():
    # 3 chunks of 1 MiB -> abort on 3rd chunk when limit is 2 MiB
    chunk = b"x" * (1024 * 1024)
    upload = _CountingUpload([chunk, chunk, chunk, chunk])
    with pytest.raises(HTTPException) as exc_info:
        asyncio.run(read_streamed_bytes(upload, 2 * 1024 * 1024, "big.bin"))
    assert exc_info.value.status_code == 413
    assert upload.reads == 3

    # Exact limit succeeds
    exact = _CountingUpload([chunk, chunk])
    data = asyncio.run(read_streamed_bytes(exact, 2 * 1024 * 1024, "exact.bin"))
    assert len(data) == 2 * 1024 * 1024


def test_create_zip_rejects_oversized_upload_with_413(client):
    oversized = b"A" * (2 * 1024 * 1024 + 1)
    resp = client.post(
        "/api/utilities/create-zip",
        files=[("files", ("large.txt", oversized, "text/plain"))],
        data={"archive_name": "too_big"},
    )
    assert resp.status_code == 413


def test_empty_corrupted_and_truncated_uploads(client):
    # Empty uploads across studios
    for endpoint, fname, mime in [
        ("/api/pdf/compress", "empty.pdf", "application/pdf"),
        ("/api/image/compress", "empty.png", "image/png"),
        ("/api/document/word-to-pdf", "empty.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document"),
        ("/api/utilities/inspect-zip", "empty.zip", "application/zip"),
    ]:
        r = client.post(endpoint, files={"file": (fname, b"", mime)})
        assert r.status_code == 400, f"{endpoint} returned {r.status_code}: {r.text}"

    # Truncated PDF (valid %PDF- header, truncated body)
    r_pdf = client.post(
        "/api/pdf/compress",
        files={"file": ("trunc.pdf", b"%PDF-1.4\n1 0 obj\n<< /Type", "application/pdf")},
    )
    assert r_pdf.status_code == 400, f"Truncated PDF returned {r_pdf.status_code}: {r_pdf.text}"

    # Truncated PNG (valid PNG signature, truncated IHDR)
    r_png = client.post(
        "/api/image/compress",
        files={"file": ("trunc.png", b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00", "image/png")},
    )
    assert r_png.status_code == 400, f"Truncated PNG returned {r_png.status_code}: {r_png.text}"

    # Corrupted DOCX (valid ZIP container with [Content_Types].xml, invalid OOXML payload)
    bad_docx = BytesIO()
    with zipfile.ZipFile(bad_docx, "w") as zf:
        zf.writestr("[Content_Types].xml", b"<corrupt")
    r_docx = client.post(
        "/api/document/word-to-pdf",
        files={"file": ("bad.docx", bad_docx.getvalue(), "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
    )
    assert r_docx.status_code == 400, f"Corrupt DOCX returned {r_docx.status_code}: {r_docx.text}"


def test_concurrent_uploads_succeed_without_collisions(client):
    pdf_bytes = make_pdf_bytes(1, with_image=True)
    png_bytes = make_image_bytes("PNG", (120, 120))

    def _run_job(idx: int) -> tuple[int, str, bytes]:
        if idx % 2 == 0:
            r = client.post(
                "/api/pdf/compress",
                files={"file": (f"doc_{idx}.pdf", pdf_bytes, "application/pdf")},
            )
        else:
            r = client.post(
                "/api/image/convert",
                files={"file": (f"img_{idx}.png", png_bytes, "image/png")},
                data={"target_format": "webp"},
            )
        assert r.status_code == 200, r.text
        payload = r.json()
        dl = client.get(payload["download_url"])
        assert dl.status_code == 200
        return r.status_code, payload["artifact_id"], dl.content

    with ThreadPoolExecutor(max_workers=6) as pool:
        results = list(pool.map(_run_job, range(8)))

    artifact_ids = [aid for _, aid, _ in results]
    assert len(set(artifact_ids)) == 8
    assert all(len(content) > 0 for _, _, content in results)


def test_temp_workspace_cleaned_up_after_failure(client):
    settings = get_settings()
    before = set(settings.temp_dir.glob("fn_fail_test_*"))

    with pytest.raises(RuntimeError, match="simulated failure"):
        with temp_workspace("fn_fail_test_") as work:
            (work / "partial.tmp").write_bytes(b"transient secret bytes")
            assert work.is_dir()
            raise RuntimeError("simulated failure")

    after = set(settings.temp_dir.glob("fn_fail_test_*"))
    assert after == before
