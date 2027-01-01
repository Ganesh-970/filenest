from __future__ import annotations

import pytest
from fastapi import HTTPException

from app.core.security import ensure_within_dir, get_extension, safe_stem, sanitize_filename


def test_sanitize_filename_strips_traversal_and_windows_paths():
    assert sanitize_filename("../../etc/passwd") == "passwd"
    assert sanitize_filename(r"C:\Users\victim\secret\report.pdf") == "report.pdf"
    assert sanitize_filename("   ") == "file"
    assert sanitize_filename("..") == "file"
    assert sanitize_filename(None) == "file"


def test_sanitize_filename_neutralizes_windows_reserved_names():
    assert sanitize_filename("CON.pdf") == "file_CON.pdf"
    assert sanitize_filename("nul.txt") == "file_nul.txt"
    assert sanitize_filename("COM1.docx") == "file_COM1.docx"
    assert sanitize_filename("lpt9.png") == "file_lpt9.png"


def test_sanitize_filename_strips_control_chars_and_bounds_length():
    assert sanitize_filename("hello\x00\x1fworld.txt") == "helloworld.txt"
    long_name = ("a" * 150) + ".pdf"
    result = sanitize_filename(long_name)
    assert result.endswith(".pdf")
    assert len(result) <= 104
    assert safe_stem("my report (final).pdf") == "my_report_final"


def test_get_extension_normalizes_case_and_paths():
    assert get_extension("/tmp/sub/PHOTO.JPEG") == ".jpeg"
    assert get_extension(r"C:\dir\Archive.ZIP") == ".zip"
    assert get_extension("no_extension") == ""


def test_ensure_within_dir_blocks_escape(tmp_path):
    base = tmp_path / "sandbox"
    base.mkdir()
    inside = base / "nested" / "file.txt"
    inside.parent.mkdir()
    inside.write_text("ok", encoding="utf-8")

    assert ensure_within_dir(inside, base) == inside.resolve()
    assert ensure_within_dir(base, base) == base.resolve()

    outside = tmp_path / "outside.txt"
    outside.write_text("nope", encoding="utf-8")
    with pytest.raises(HTTPException) as exc_info:
        ensure_within_dir(base / ".." / "outside.txt", base)
    assert exc_info.value.status_code == 400
