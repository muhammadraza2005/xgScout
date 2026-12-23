"""Fast SQLite session metadata registry paired with LangGraph checkpoints.

Why a companion `scouting_sessions` table?
LangGraph's `SqliteSaver` stores serialized MsgPack graph state blobs per superstep.
A lightweight relational index table allows `GET /api/v1/scouting/sessions` (used by
dashboards and sidebars) to list recent runs, statuses, and top targets in <1ms without
deserializing dozens of full MsgPack checkpoint snapshots.
"""

from __future__ import annotations

import sqlite3
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Literal

from app.config import settings

SessionStatus = Literal["running", "completed", "failed"]


class SessionStore:
    """Thread-safe SQLite metadata index for scouting committee threads."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path: Path = db_path or settings.checkpoint_db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(str(self.db_path), timeout=5.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=5000;")
        return conn

    def _init_schema(self) -> None:
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS scouting_sessions (
                    thread_id TEXT PRIMARY KEY,
                    report_id TEXT,
                    raw_request TEXT NOT NULL,
                    target_role TEXT,
                    status TEXT NOT NULL,
                    revision_count INTEGER NOT NULL DEFAULT 0,
                    top_recommendation TEXT,
                    error_message TEXT,
                    created_at TEXT NOT NULL,
                    updated_at TEXT NOT NULL
                )
                """
            )
            conn.execute(
                "CREATE INDEX IF NOT EXISTS idx_sessions_updated_at ON scouting_sessions(updated_at DESC)"
            )
            conn.commit()

    def create_or_reset_session(self, thread_id: str, raw_request: str) -> dict[str, Any]:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            existing = conn.execute(
                "SELECT created_at FROM scouting_sessions WHERE thread_id = ?",
                (thread_id,),
            ).fetchone()
            created_at = str(existing["created_at"]) if existing else now

            conn.execute(
                """
                INSERT INTO scouting_sessions (
                    thread_id, report_id, raw_request, target_role, status,
                    revision_count, top_recommendation, error_message, created_at, updated_at
                )
                VALUES (?, NULL, ?, NULL, 'running', 0, NULL, NULL, ?, ?)
                ON CONFLICT(thread_id) DO UPDATE SET
                    raw_request = excluded.raw_request,
                    status = 'running',
                    error_message = NULL,
                    updated_at = excluded.updated_at
                """,
                (thread_id, raw_request, created_at, now),
            )
            conn.commit()
        return self.get_session(thread_id) or {}

    def update_progress(
        self,
        thread_id: str,
        *,
        target_role: str | None = None,
        revision_count: int | None = None,
    ) -> None:
        now = datetime.now(timezone.utc).isoformat()
        updates: list[str] = ["updated_at = ?"]
        params: list[Any] = [now]

        if target_role is not None:
            updates.append("target_role = ?")
            params.append(target_role)
        if revision_count is not None:
            updates.append("revision_count = ?")
            params.append(int(revision_count))

        params.append(thread_id)
        sql = f"UPDATE scouting_sessions SET {', '.join(updates)} WHERE thread_id = ?"
        with self._lock, self._connect() as conn:
            conn.execute(sql, params)
            conn.commit()

    def mark_completed(
        self,
        thread_id: str,
        *,
        report_id: str | None,
        target_role: str,
        revision_count: int,
        top_recommendation: str | None,
    ) -> None:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE scouting_sessions
                SET status = 'completed',
                    report_id = ?,
                    target_role = ?,
                    revision_count = ?,
                    top_recommendation = ?,
                    error_message = NULL,
                    updated_at = ?
                WHERE thread_id = ?
                """,
                (report_id, target_role, int(revision_count), top_recommendation, now, thread_id),
            )
            conn.commit()

    def mark_failed(self, thread_id: str, error_message: str) -> None:
        now = datetime.now(timezone.utc).isoformat()
        with self._lock, self._connect() as conn:
            conn.execute(
                """
                UPDATE scouting_sessions
                SET status = 'failed',
                    error_message = ?,
                    updated_at = ?
                WHERE thread_id = ?
                """,
                (error_message[:1000], now, thread_id),
            )
            conn.commit()

    def get_session(self, thread_id: str) -> dict[str, Any] | None:
        with self._connect() as conn:
            row = conn.execute(
                "SELECT * FROM scouting_sessions WHERE thread_id = ?",
                (thread_id,),
            ).fetchone()
        return dict(row) if row else None

    def list_sessions(self, limit: int = 25) -> list[dict[str, Any]]:
        safe_limit = max(1, min(int(limit), 100))
        with self._connect() as conn:
            rows = conn.execute(
                "SELECT * FROM scouting_sessions ORDER BY updated_at DESC LIMIT ?",
                (safe_limit,),
            ).fetchall()
        return [dict(r) for r in rows]

    def delete_session(self, thread_id: str) -> bool:
        """Delete session metadata and associated LangGraph SQLite checkpoint rows."""
        with self._lock, self._connect() as conn:
            cur = conn.execute(
                "DELETE FROM scouting_sessions WHERE thread_id = ?",
                (thread_id,),
            )
            deleted = cur.rowcount > 0
            # Also clean LangGraph's checkpoint tables if present
            for table_name in ("checkpoints", "writes"):
                try:
                    conn.execute(f"DELETE FROM {table_name} WHERE thread_id = ?", (thread_id,))
                except sqlite3.OperationalError:
                    pass
            conn.commit()
        return deleted
