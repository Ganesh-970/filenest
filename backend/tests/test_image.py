from __future__ import annotations

from io import BytesIO

from PIL import Image

from tests.conftest import make_image_bytes


def test_image_conversions(client):
    png = make_image_bytes("PNG", (200, 150))
    for target, expected_mime in [
        ("jpg", "image/jpeg"),
        ("webp", "image/webp"),
        ("bmp", "image/bmp"),
        ("tiff", "image/tiff"),
        ("gif", "image/gif"),
    ]:
        resp = client.post(
            "/api/image/convert",
            files={"file": ("src.png", png, "image/png")},
            data={"target_format": target, "quality": "85"},
        )
        assert resp.status_code == 200, f"Failed converting to {target}: {resp.text}"
        assert resp.json()["mime_type"] == expected_mime
        dl = client.get(resp.json()["download_url"])
        assert dl.status_code == 200 and len(dl.content) > 0


def test_image_compress_resize_crop(client):
    jpg = make_image_bytes("JPEG", (800, 600))
    r_comp = client.post(
        "/api/image/compress",
        files={"file": ("photo.jpg", jpg, "image/jpeg")},
        data={"quality": "45", "output_format": "original"},
    )
    assert r_comp.status_code == 200
    assert r_comp.json()["output_size_bytes"] <= r_comp.json()["original_size_bytes"]

    r_res = client.post(
        "/api/image/resize",
        files={"file": ("photo.jpg", jpg, "image/jpeg")},
        data={"width": "400", "maintain_aspect": "true"},
    )
    assert r_res.status_code == 200
    resized = Image.open(BytesIO(client.get(r_res.json()["download_url"]).content))
    assert resized.size == (400, 300)

    r_crop = client.post(
        "/api/image/crop",
        files={"file": ("photo.jpg", jpg, "image/jpeg")},
        data={"x": "50", "y": "50", "width": "200", "height": "150"},
    )
    assert r_crop.status_code == 200
    cropped = Image.open(BytesIO(client.get(r_crop.json()["download_url"]).content))
    assert cropped.size == (200, 150)
