from __future__ import annotations

import stat
import zipfile
from io import BytesIO

import pytest
from fastapi import HTTPException

from app.processors.utilities import zip_ops


def _build_zip(entries: list[tuple[str, bytes, int | None]]) -> bytes:
    buf = BytesIO()
    with zipfile.ZipFile(buf, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        for name, data, ext_attr in entries:
            info = zipfile.ZipInfo(name)
            if ext_attr is not None:
                info.external_attr = ext_attr
            zf.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED)
    return buf.getvalue()


def test_zip_slip_traversal_neutralized(client):
    payload = _build_zip([
        ("../../outside.txt", b"escaped?", None),
        ("nested/../../../deeper.txt", b"still-safe", None),
    ])
    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("slip.zip", payload, "application/zip")},
    )
    assert r_ins.status_code == 200, r_ins.text
    names = [e["name"] for e in r_ins.json()["entries"]]
    assert names == ["outside.txt", "nested/deeper.txt"]
    assert all(".." not in n and not n.startswith("/") for n in names)

    r_ex = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("slip.zip", payload, "application/zip")},
        data={"entry_name": "../../outside.txt"},
    )
    assert r_ex.status_code == 200
    assert r_ex.json()["filename"] == "outside.txt"
    assert client.get(r_ex.json()["download_url"]).content == b"escaped?"

    r_bad = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("slip.zip", payload, "application/zip")},
        data={"entry_name": "../../.."},
    )
    assert r_bad.status_code == 400


def test_zip_absolute_and_windows_drive_paths(client):
    payload = _build_zip([
        ("/etc/passwd", b"root:x:0:0", None),
        (r"C:\Windows\System32\drivers\etc\hosts", b"127.0.0.1 localhost", None),
        ("D:secret.txt", b"drive-rel", None),
    ])
    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("paths.zip", payload, "application/zip")},
    )
    assert r_ins.status_code == 200, r_ins.text
    names = [e["name"] for e in r_ins.json()["entries"]]
    assert names == ["etc/passwd", "Windows/System32/drivers/etc/hosts", "secret.txt"]

    r_ex = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("paths.zip", payload, "application/zip")},
        data={"entry_name": r"C:\Windows\System32\drivers\etc\hosts"},
    )
    assert r_ex.status_code == 200
    assert r_ex.json()["filename"] == "hosts"
    assert client.get(r_ex.json()["download_url"]).content == b"127.0.0.1 localhost"


def test_zip_symlink_flagged_and_extraction_blocked(client):
    symlink_attr = (stat.S_IFLNK | 0o777) << 16
    payload = _build_zip([
        ("link_to_secret", b"/etc/shadow", symlink_attr),
        ("normal.txt", b"safe content", None),
    ])
    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("symlink.zip", payload, "application/zip")},
    )
    assert r_ins.status_code == 200, r_ins.text
    body = r_ins.json()
    assert body["contains_symlinks"] is True
    by_name = {e["name"]: e for e in body["entries"]}
    assert by_name["link_to_secret"]["symlink"] is True
    assert by_name["normal.txt"]["symlink"] is False

    r_ex = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("symlink.zip", payload, "application/zip")},
        data={"entry_name": "link_to_secret"},
    )
    assert r_ex.status_code == 400
    assert "symbolic link" in r_ex.json()["detail"].lower()


def test_zip_bomb_extreme_compression_ratio_rejected(client, monkeypatch):
    # 2.5 MB of zeros compresses to a few kilobytes (> 500:1 ratio)
    bomb_payload = _build_zip([("zeros.bin", b"\x00" * (2_500_000), None)])

    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("bomb.zip", bomb_payload, "application/zip")},
    )
    assert r_ins.status_code == 413
    assert "compression ratio" in r_ins.json()["detail"].lower()

    r_ex = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("bomb.zip", bomb_payload, "application/zip")},
        data={"entry_name": "zeros.bin"},
    )
    assert r_ex.status_code == 413

    # Also simulate a spoofed ZIP header (declared size small, actual stream > limit)
    monkeypatch.setattr(zip_ops, "MAX_TOTAL_UNCOMPRESSED_BYTES", 50_000)
    monkeypatch.setattr(zip_ops, "RATIO_CHECK_MIN_BYTES", 10_000_000)
    streamed_bomb = _build_zip([("payload.txt", b"A" * 80_000, None)])
    with zipfile.ZipFile(BytesIO(streamed_bomb)) as _:
        pass
    with pytest.raises(HTTPException) as exc_info:
        zip_ops.extract_single_zip_entry(streamed_bomb, "streamed.zip", "payload.txt")
    assert exc_info.value.status_code == 413


def test_zip_with_thousands_of_entries_rejected(client):
    entries = [(f"file_{i:04d}.txt", b"x", None) for i in range(1500)]
    huge_index_zip = _build_zip(entries)

    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("many.zip", huge_index_zip, "application/zip")},
    )
    assert r_ins.status_code == 400
    assert "max supported" in r_ins.json()["detail"].lower()

    r_ex = client.post(
        "/api/utilities/extract-zip-entry",
        files={"file": ("many.zip", huge_index_zip, "application/zip")},
        data={"entry_name": "file_0000.txt"},
    )
    assert r_ex.status_code == 400


@pytest.mark.filterwarnings("ignore:Duplicate name:UserWarning")
def test_zip_duplicate_filenames_and_nested_archives(client):
    # create_zip_archive must never produce colliding entry names
    archive_bytes, _ = zip_ops.create_zip_archive([
        (b"one", "note.txt"),
        (b"two", "note.txt"),
        (b"three", "note_2.txt"),
    ])
    with zipfile.ZipFile(BytesIO(archive_bytes)) as zf:
        names = zf.namelist()
        assert names == ["note.txt", "note_2.txt", "note_2_2.txt"]
        assert len(set(names)) == 3

    # inspect_zip_archive flags duplicate uploaded names and nested archives without extracting them
    inner_zip = _build_zip([("secret_inside.txt", b"nested-data", None)])
    outer_zip = _build_zip([
        ("readme.txt", b"first", None),
        ("readme.txt", b"second", None),
        ("inner.zip", inner_zip, None),
    ])
    r_ins = client.post(
        "/api/utilities/inspect-zip",
        files={"file": ("outer.zip", outer_zip, "application/zip")},
    )
    assert r_ins.status_code == 200, r_ins.text
    data = r_ins.json()
    assert data["duplicate_count"] == 1
    assert data["contains_nested_archives"] is True
    names = [e["name"] for e in data["entries"]]
    assert "secret_inside.txt" not in names
    assert [e for e in data["entries"] if e["name"] == "inner.zip"][0]["nested_archive"] is True
