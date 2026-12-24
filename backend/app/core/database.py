from __future__ import annotations

import sqlite3
from collections.abc import Generator
from contextlib import contextmanager

from app.core.config import get_settings


def init_db() -> None:
    """Initialize SQLite tables for processing history and job metadata."""
    settings = get_settings()
    with sqlite3.connect(str(settings.db_path)) as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS processing_history (
                id TEXT PRIMARY KEY,
                original_filename TEXT NOT NULL,
                tool_slug TEXT NOT NULL,
                tool_name TEXT NOT NULL,
                category TEXT NOT NULL,
                status TEXT NOT NULL,
                input_size_bytes INTEGER NOT NULL DEFAULT 0,
                output_size_bytes INTEGER,
                reduction_percent REAL,
                output_filename TEXT,
                engine TEXT,
                error_message TEXT,
                created_at TEXT NOT NULL
            )
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_history_created_at
            ON processing_history(created_at DESC)
            """
        )
        conn.execute(
            """
            CREATE INDEX IF NOT EXISTS idx_history_tool_slug
            ON processing_history(tool_slug)
            """
        )
        conn.commit()


@contextmanager
def get_db() -> Generator[sqlite3.Connection, None, None]:
    settings = get_settings()
    conn = sqlite3.connect(str(settings.db_path))
    conn.row_factory = sqlite3.Row
    try:
        yield conn
    finally:
        conn.close()
