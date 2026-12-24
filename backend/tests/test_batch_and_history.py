from __future__ import annotations

import json
import zipfile
from io import BytesIO

from tests.conftest import make_image_bytes, make_pdf_bytes


def test_batch_image_convert_and_zip(client):
    img1 = make_image_bytes("PNG", (120, 120))
    img2 = make_image_bytes("PNG", (160, 100))
    resp = client.post(
        "/api/batch/process",
        files=[
            ("files", ("one.png", img1, "image/png")),
            ("files", ("two.png", img2, "image/png")),
        ],
        data={"operation": "image-convert", "options_json": json.dumps({"target_format": "webp", "quality": 80})},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert body["succeeded"] == 2
    assert body["failed"] == 0
    zip_bytes = client.get(body["zip_download_url"]).content
    with zipfile.ZipFile(BytesIO(zip_bytes)) as zf:
        assert len(zf.namelist()) == 2
        assert all(n.endswith(".webp") for n in zf.namelist())


def test_dashboard_and_history_endpoints(client):
    # Ensure at least one job exists
    client.post(
        "/api/pdf/compress",
        files={"file": ("hist.pdf", make_pdf_bytes(1), "application/pdf")},
        data={"level": "medium"},
    )
    dash = client.get("/api/dashboard")
    assert dash.status_code == 200
    assert dash.json()["total_processed"] >= 1
    assert len(dash.json()["recent_operations"]) >= 1

    # Record a browser-side history entry
    c_rec = client.post(
        "/api/history/client",
        json={
            "original_filename": "local.png",
            "tool_slug": "image-compressor",
            "tool_name": "Image Compressor",
            "category": "image",
            "input_size_bytes": 50000,
            "output_size_bytes": 25000,
            "reduction_percent": 50.0,
            "output_filename": "local_compressed.webp",
            "engine": "browser-canvas",
        },
    )
    assert c_rec.status_code == 200
    hist = client.get("/api/history?limit=10")
    assert hist.status_code == 200
    assert any(item["original_filename"] == "local.png" for item in hist.json())
