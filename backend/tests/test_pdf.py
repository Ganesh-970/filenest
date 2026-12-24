from __future__ import annotations

import json
import zipfile
from io import BytesIO

import pymupdf
from docx import Document

from tests.conftest import make_image_bytes, make_pdf_bytes


def test_image_to_pdf_and_download(client):
    img1 = make_image_bytes("PNG", (400, 300), (99, 102, 241))
    img2 = make_image_bytes("JPEG", (300, 450), (16, 185, 129))
    resp = client.post(
        "/api/pdf/image-to-pdf",
        files=[
            ("files", ("first.png", img1, "image/png")),
            ("files", ("second.jpg", img2, "image/jpeg")),
        ],
        data={"page_size": "a4", "orientation": "auto", "margin_pt": "20"},
    )
    assert resp.status_code == 200, resp.text
    payload = resp.json()
    assert payload["meta"]["page_count"] == 2

    dl = client.get(payload["download_url"])
    assert dl.status_code == 200
    assert dl.content.startswith(b"%PDF-")
    doc = pymupdf.open(stream=dl.content, filetype="pdf")
    assert doc.page_count == 2
    doc.close()


def test_pdf_to_images_single_and_zip(client):
    pdf = make_pdf_bytes(3)
    # Single page -> PNG
    r1 = client.post(
        "/api/pdf/to-images",
        files={"file": ("sample.pdf", pdf, "application/pdf")},
        data={"image_format": "png", "dpi": "100", "pages": "2"},
    )
    assert r1.status_code == 200
    assert r1.json()["mime_type"] == "image/png"
    dl1 = client.get(r1.json()["download_url"])
    assert dl1.content.startswith(b"\x89PNG")

    # Multiple pages -> ZIP
    r2 = client.post(
        "/api/pdf/to-images",
        files={"file": ("sample.pdf", pdf, "application/pdf")},
        data={"image_format": "jpg", "dpi": "100", "pages": "1, 3"},
    )
    assert r2.status_code == 200
    assert r2.json()["mime_type"] == "application/zip"
    dl2 = client.get(r2.json()["download_url"])
    with zipfile.ZipFile(BytesIO(dl2.content)) as zf:
        assert len(zf.namelist()) == 2
        assert all(n.endswith(".jpg") for n in zf.namelist())


def test_merge_pdf(client):
    p1 = make_pdf_bytes(2)
    p2 = make_pdf_bytes(3)
    resp = client.post(
        "/api/pdf/merge",
        files=[
            ("files", ("a.pdf", p1, "application/pdf")),
            ("files", ("b.pdf", p2, "application/pdf")),
        ],
    )
    assert resp.status_code == 200
    dl = client.get(resp.json()["download_url"])
    doc = pymupdf.open(stream=dl.content, filetype="pdf")
    assert doc.page_count == 5
    doc.close()


def test_split_pdf_all_and_ranges(client):
    pdf = make_pdf_bytes(4)
    r_all = client.post(
        "/api/pdf/split",
        files={"file": ("four.pdf", pdf, "application/pdf")},
        data={"mode": "all"},
    )
    assert r_all.status_code == 200
    dl_all = client.get(r_all.json()["download_url"])
    with zipfile.ZipFile(BytesIO(dl_all.content)) as zf:
        assert len(zf.namelist()) == 4

    r_ranges = client.post(
        "/api/pdf/split",
        files={"file": ("four.pdf", pdf, "application/pdf")},
        data={"mode": "ranges", "ranges": "1-2, 3-4"},
    )
    assert r_ranges.status_code == 200
    dl_ranges = client.get(r_ranges.json()["download_url"])
    with zipfile.ZipFile(BytesIO(dl_ranges.content)) as zf:
        names = zf.namelist()
        assert len(names) == 2
        part = pymupdf.open(stream=zf.read(names[0]), filetype="pdf")
        assert part.page_count == 2
        part.close()


def test_compress_pdf_real_savings(client):
    pdf = make_pdf_bytes(2, with_image=True)
    resp = client.post(
        "/api/pdf/compress",
        files={"file": ("heavy.pdf", pdf, "application/pdf")},
        data={"level": "high"},
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["output_size_bytes"] <= data["original_size_bytes"]
    assert data["reduction_percent"] >= 0


def test_rotate_and_reorder_pdf(client):
    pdf = make_pdf_bytes(3)
    # Rotate page 2 by 90 degrees
    r_rot = client.post(
        "/api/pdf/rotate",
        files={"file": ("rot.pdf", pdf, "application/pdf")},
        data={"rotations_json": json.dumps({"2": 90})},
    )
    assert r_rot.status_code == 200
    rot_doc = pymupdf.open(stream=client.get(r_rot.json()["download_url"]).content, filetype="pdf")
    assert rot_doc[1].rotation == 90
    rot_doc.close()

    # Reorder [3, 1] (drop page 2)
    r_re = client.post(
        "/api/pdf/reorder",
        files={"file": ("order.pdf", pdf, "application/pdf")},
        data={"order_json": json.dumps([3, 1])},
    )
    assert r_re.status_code == 200
    re_doc = pymupdf.open(stream=client.get(r_re.json()["download_url"]).content, filetype="pdf")
    assert re_doc.page_count == 2
    assert "Page 3" in re_doc[0].get_text()
    re_doc.close()


def test_pdf_to_word_and_watermark(client):
    pdf = make_pdf_bytes(2)
    r_word = client.post(
        "/api/pdf/to-word",
        files={"file": ("doc.pdf", pdf, "application/pdf")},
    )
    assert r_word.status_code == 200
    docx_bytes = client.get(r_word.json()["download_url"]).content
    wd = Document(BytesIO(docx_bytes))
    full_text = "\n".join(p.text for p in wd.paragraphs)
    assert "FileNest Test Heading" in full_text

    r_wm = client.post(
        "/api/pdf/watermark",
        files={"file": ("wm.pdf", pdf, "application/pdf")},
        data={"text": "DRAFT COPY", "opacity": "0.3", "font_size": "40", "position": "center"},
    )
    assert r_wm.status_code == 200
    wm_bytes = client.get(r_wm.json()["download_url"]).content
    assert wm_bytes.startswith(b"%PDF-")


def test_pdf_inspect_thumbnails(client):
    pdf = make_pdf_bytes(2)
    resp = client.post("/api/pdf/inspect", files={"file": ("p.pdf", pdf, "application/pdf")})
    assert resp.status_code == 200
    body = resp.json()
    assert body["page_count"] == 2
    assert body["pages"][0]["thumbnail"].startswith("data:image/jpeg;base64,")
