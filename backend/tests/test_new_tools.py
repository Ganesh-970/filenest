from __future__ import annotations

import zipfile
from io import BytesIO

import pymupdf

from tests.conftest import make_image_bytes, make_pdf_bytes


def test_protect_and_unlock_pdf(client):
    pdf = make_pdf_bytes(2)
    r_prot = client.post(
        "/api/pdf/protect",
        files={"file": ("secret.pdf", pdf, "application/pdf")},
        data={"password": "myPassword123"},
    )
    assert r_prot.status_code == 200, r_prot.text
    prot_bytes = client.get(r_prot.json()["download_url"]).content

    doc_locked = pymupdf.open(stream=prot_bytes, filetype="pdf")
    assert doc_locked.needs_pass
    doc_locked.close()

    # Wrong password rejected cleanly
    r_bad = client.post(
        "/api/pdf/unlock",
        files={"file": ("secret_protected.pdf", prot_bytes, "application/pdf")},
        data={"password": "wrongPassword"},
    )
    assert r_bad.status_code == 400

    # Right password unlocks cleanly
    r_ok = client.post(
        "/api/pdf/unlock",
        files={"file": ("secret_protected.pdf", prot_bytes, "application/pdf")},
        data={"password": "myPassword123"},
    )
    assert r_ok.status_code == 200, r_ok.text
    unlocked = pymupdf.open(stream=client.get(r_ok.json()["download_url"]).content, filetype="pdf")
    assert not unlocked.needs_pass
    assert unlocked.page_count == 2
    unlocked.close()


def test_page_numbers_extract_and_delete(client):
    pdf = make_pdf_bytes(4)
    r_num = client.post(
        "/api/pdf/page-numbers",
        files={"file": ("report.pdf", pdf, "application/pdf")},
        data={"position": "bottom-center", "fmt": "page_n_of_total", "start_number": "1"},
    )
    assert r_num.status_code == 200, r_num.text
    num_doc = pymupdf.open(stream=client.get(r_num.json()["download_url"]).content, filetype="pdf")
    assert "Page 1 of 4" in num_doc[0].get_text()
    num_doc.close()

    r_ext = client.post(
        "/api/pdf/extract-pages",
        files={"file": ("report.pdf", pdf, "application/pdf")},
        data={"pages": "2, 4"},
    )
    assert r_ext.status_code == 200
    ext_doc = pymupdf.open(stream=client.get(r_ext.json()["download_url"]).content, filetype="pdf")
    assert ext_doc.page_count == 2
    assert "Page 2" in ext_doc[0].get_text()
    ext_doc.close()

    r_del = client.post(
        "/api/pdf/delete-pages",
        files={"file": ("report.pdf", pdf, "application/pdf")},
        data={"pages": "1, 3"},
    )
    assert r_del.status_code == 200
    del_doc = pymupdf.open(stream=client.get(r_del.json()["download_url"]).content, filetype="pdf")
    assert del_doc.page_count == 2
    assert "Page 2" in del_doc[0].get_text()
    del_doc.close()


def test_create_inspect_and_extract_zip(client):
    img = make_image_bytes("PNG", (80, 80))
    txt = b"Hello from FileNest ZIP test!"
    r_zip = client.post(
        "/api/utilities/create-zip",
        files=[
            ("files", ("hello.txt", txt, "text/plain")),
            ("files", ("swatch.png", img, "image/png")),
        ],
        data={"archive_name": "bundle_test"},
    )
    assert r_zip.status_code == 200, r_zip.text
    zip_bytes = client.get(r_zip.json()["download_url"]).content
    with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
        assert sorted(zf.namelist()) == ["hello.txt", "swatch.png"]

    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("bundle_test.zip", zip_bytes, "application/zip")},
    )
    assert r_ins.status_code == 200
    assert r_ins.json()["entry_count"] == 2

    r_ex = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("bundle_test.zip", zip_bytes, "application/zip")},
        data={"entry_name": "hello.txt"},
    )
    assert r_ex.status_code == 200
    dl = client.get(r_ex.json()["download_url"])
    assert dl.content == txt


def test_zip_validation_and_error_responses(client):
    r_bad_ext = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("not_zip.txt", b"hello", "text/plain")},
    )
    assert r_bad_ext.status_code == 400

    r_spoof = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("spoofed.zip", b"definitely not a zip", "application/zip")},
        data={"entry_name": "hello.txt"},
    )
    assert r_spoof.status_code == 400

    big_zip = b"PK\x03\x04" + (b"0" * (2 * 1024 * 1024 + 1024))
    r_big = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("huge.zip", big_zip, "application/zip")},
    )
    assert r_big.status_code == 413

    buf = BytesIO()
    with zipfile.ZipFile(buf, "w") as zf:
        zf.writestr("exists.txt", b"ok")
    r_missing = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("ok.zip", buf.getvalue(), "application/zip")},
        data={"entry_name": "missing.txt"},
    )
    assert r_missing.status_code == 404
