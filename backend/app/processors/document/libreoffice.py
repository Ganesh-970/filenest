from __future__ import annotations

import subprocess
from pathlib import Path

from app.core.config import get_settings
from app.core.storage import temp_workspace


def convert_with_libreoffice(input_bytes: bytes, input_filename: str) -> bytes | None:
    """Convert an Office file to PDF using LibreOffice headless if available.

    Returns PDF bytes on success, or None if LibreOffice is not installed.
    Raises RuntimeError if LibreOffice is installed but conversion fails.
    """
    settings = get_settings()
    soffice = settings.detect_libreoffice()
    if not soffice:
        return None

    with temp_workspace("fn_lo_") as work_dir:
        in_path = work_dir / input_filename
        out_dir = work_dir / "out"
        out_dir.mkdir(parents=True, exist_ok=True)
        in_path.write_bytes(input_bytes)

        # Give LibreOffice an isolated user profile to avoid concurrent lock collisions
        profile_dir = work_dir / "lo_profile"
        profile_uri = profile_dir.as_uri()
        cmd = [
            soffice,
            f"-env:UserInstallation={profile_uri}",
            "--headless",
            "--norestore",
            "--convert-to",
            "pdf",
            "--outdir",
            str(out_dir),
            str(in_path),
        ]
        try:
            proc = subprocess.run(
                cmd,
                capture_output=True,
                text=True,
                timeout=90,
                check=False,
            )
        except subprocess.TimeoutExpired as exc:
            raise RuntimeError("LibreOffice conversion timed out after 90 seconds.") from exc

        expected_pdf = out_dir / f"{Path(input_filename).stem}.pdf"
        if proc.returncode != 0 or not expected_pdf.is_file():
            stderr = (proc.stderr or proc.stdout or "").strip()[:300]
            raise RuntimeError(f"LibreOffice failed to convert '{input_filename}'. {stderr}".strip())
        return expected_pdf.read_bytes()
