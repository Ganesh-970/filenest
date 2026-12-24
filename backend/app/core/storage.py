from __future__ import annotations

import shutil
import tempfile
from collections.abc import Generator
from contextlib import contextmanager
from pathlib import Path

from app.core.config import get_settings


@contextmanager
def temp_workspace(prefix: str = "fn_job_") -> Generator[Path, None, None]:
    """Create an isolated temporary directory and always delete it on exit."""
    settings = get_settings()
    path = Path(tempfile.mkdtemp(prefix=prefix, dir=str(settings.temp_dir)))
    try:
        yield path
    finally:
        shutil.rmtree(path, ignore_errors=True)
