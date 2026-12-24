from __future__ import annotations


def test_empty_file_rejected(client):
    resp = client.post(
        "/api/pdf/compress",
        files={"file": ("empty.pdf", b"", "application/pdf")},
    )
    assert resp.status_code == 400
    assert "empty" in resp.json()["detail"].lower()


def test_invalid_magic_bytes_rejected(client):
    resp = client.post(
        "/api/pdf/compress",
        files={"file": ("fake.pdf", b"not actually a pdf file", "application/pdf")},
    )
    assert resp.status_code == 400
    assert "valid pdf" in resp.json()["detail"].lower()


def test_unsupported_extension_rejected(client):
    resp = client.post(
        "/api/document/word-to-pdf",
        files={"file": ("script.exe", b"MZ\x90\x00", "application/octet-stream")},
    )
    assert resp.status_code == 400
    assert "unsupported" in resp.json()["detail"].lower()


def test_oversized_file_rejected(client):
    # conftest sets limit to 2 MB
    big = b"%PDF-1.4\n" + (b"0" * (2 * 1024 * 1024 + 1024))
    resp = client.post(
        "/api/pdf/compress",
        files={"file": ("huge.pdf", big, "application/pdf")},
    )
    assert resp.status_code == 413


def test_path_traversal_sanitized_and_invalid_artifact_id(client):
    bad = client.get("/api/files/../../etc/passwd/download")
    assert bad.status_code in (400, 404)

    bad2 = client.get("/api/files/not-a-valid-hex/download")
    assert bad2.status_code == 400


def test_health_and_capabilities(client):
    h = client.get("/api/health")
    assert h.status_code == 200
    assert h.json()["status"] == "ok"

    c = client.get("/api/capabilities")
    assert c.status_code == 200
    assert c.json()["app_name"] == "FileNest"
    assert isinstance(c.json()["libreoffice_available"], bool)
