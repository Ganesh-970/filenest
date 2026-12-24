from __future__ import annotations

import uuid
from datetime import datetime, timezone

from app.core.database import get_db
from app.schemas.common import DashboardSummary, HistoryEntry
from app.services.artifact_service import get_storage_stats


def record_history(
    *,
    original_filename: str,
    tool_slug: str,
    tool_name: str,
    category: str,
    status: str = "completed",
    input_size_bytes: int = 0,
    output_size_bytes: int | None = None,
    reduction_percent: float | None = None,
    output_filename: str | None = None,
    engine: str | None = None,
    error_message: str | None = None,
) -> str:
    """Persist a real processing job record in SQLite."""
    job_id = uuid.uuid4().hex
    now_iso = datetime.now(timezone.utc).isoformat()
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO processing_history (
                id, original_filename, tool_slug, tool_name, category, status,
                input_size_bytes, output_size_bytes, reduction_percent,
                output_filename, engine, error_message, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                job_id,
                original_filename[:255],
                tool_slug[:80],
                tool_name[:120],
                category[:40],
                status,
                max(0, int(input_size_bytes)),
                int(output_size_bytes) if output_size_bytes is not None else None,
                float(reduction_percent) if reduction_percent is not None else None,
                output_filename[:255] if output_filename else None,
                engine[:80] if engine else None,
                error_message[:500] if error_message else None,
                now_iso,
            ),
        )
        conn.commit()
    return job_id


def list_history(limit: int = 50) -> list[HistoryEntry]:
    safe_limit = max(1, min(limit, 200))
    with get_db() as conn:
        rows = conn.execute(
            """
            SELECT * FROM processing_history
            ORDER BY created_at DESC
            LIMIT ?
            """,
            (safe_limit,),
        ).fetchall()
    return [HistoryEntry(**dict(row)) for row in rows]


def clear_history() -> int:
    with get_db() as conn:
        cur = conn.execute("DELETE FROM processing_history")
        conn.commit()
        return cur.rowcount


def get_dashboard_summary() -> DashboardSummary:
    with get_db() as conn:
        totals = conn.execute(
            """
            SELECT
                COUNT(*) AS total,
                SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) AS succeeded,
                SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) AS failed,
                COALESCE(SUM(CASE WHEN status = 'completed' THEN input_size_bytes ELSE 0 END), 0) AS total_in,
                COALESCE(SUM(CASE WHEN status = 'completed' THEN COALESCE(output_size_bytes, 0) ELSE 0 END), 0) AS total_out,
                COALESCE(SUM(
                    CASE WHEN status = 'completed' AND output_size_bytes IS NOT NULL AND input_size_bytes > output_size_bytes
                    THEN input_size_bytes - output_size_bytes ELSE 0 END
                ), 0) AS saved
            FROM processing_history
            """
        ).fetchone()

        cat_rows = conn.execute(
            """
            SELECT category, COUNT(*) AS count
            FROM processing_history
            GROUP BY category
            ORDER BY count DESC
            """
        ).fetchall()

        tool_rows = conn.execute(
            """
            SELECT tool_slug, tool_name, category, COUNT(*) AS count, MAX(created_at) AS last_used
            FROM processing_history
            GROUP BY tool_slug, tool_name, category
            ORDER BY count DESC, last_used DESC
            LIMIT 8
            """
        ).fetchall()

        daily_rows = conn.execute(
            """
            SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
            FROM processing_history
            GROUP BY day
            ORDER BY day ASC
            LIMIT 14
            """
        ).fetchall()

    temp_bytes, active_artifacts = get_storage_stats()
    recent = list_history(limit=15)

    return DashboardSummary(
        total_processed=int(totals["total"] or 0),
        succeeded_count=int(totals["succeeded"] or 0),
        failed_count=int(totals["failed"] or 0),
        total_input_bytes=int(totals["total_in"] or 0),
        total_output_bytes=int(totals["total_out"] or 0),
        total_bytes_saved=int(totals["saved"] or 0),
        temp_storage_bytes=temp_bytes,
        active_artifacts=active_artifacts,
        by_category=[{"category": r["category"], "count": int(r["count"])} for r in cat_rows],
        top_tools=[
            {
                "tool_slug": r["tool_slug"],
                "tool_name": r["tool_name"],
                "category": r["category"],
                "count": int(r["count"]),
                "last_used": r["last_used"],
            }
            for r in tool_rows
        ],
        recent_operations=recent,
        daily_activity=[{"day": r["day"], "count": int(r["count"])} for r in daily_rows],
    )
