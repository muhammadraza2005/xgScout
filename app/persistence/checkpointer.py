"""Persistent SQLite LangGraph checkpointer configured with WAL mode & strict MsgPack serde."""

from __future__ import annotations

import sqlite3
from pathlib import Path

from langgraph.checkpoint.sqlite import SqliteSaver

from app.agents.graph import create_checkpoint_serializer
from app.config import settings


class ManagedSqliteCheckpointer:
    """Lifecycle wrapper around `sqlite3.Connection` + LangGraph `SqliteSaver`."""

    def __init__(self, db_path: Path | None = None) -> None:
        self.db_path: Path = db_path or settings.checkpoint_db_path
        self.db_path.parent.mkdir(parents=True, exist_ok=True)

        self.conn = sqlite3.connect(
            str(self.db_path),
            check_same_thread=False,
        )
        # Enable Write-Ahead Logging (WAL) so concurrent background SSE threads and HTTP reads don't block
        self.conn.execute("PRAGMA journal_mode=WAL;")
        self.conn.execute("PRAGMA synchronous=NORMAL;")
        self.conn.execute("PRAGMA busy_timeout=5000;")

        self.saver = SqliteSaver(
            self.conn,
            serde=create_checkpoint_serializer(),
        )
        self.saver.setup()

    def close(self) -> None:
        """Flush and close the underlying SQLite connection cleanly during FastAPI shutdown."""
        try:
            self.conn.close()
        except Exception:
            pass
