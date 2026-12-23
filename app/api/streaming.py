"""Non-blocking LangGraph-to-SSE async streaming bridge.

Architecture:
LangGraph's `graph.stream(..., stream_mode="updates")` runs synchronous node work
(SQLite queries, ChromaDB ONNX embeddings, HTTP calls, Gemini invocations). Running it
directly inside an `async def` endpoint would block FastAPI's event loop.

Instead, we execute `graph.stream` in a dedicated daemon worker thread and push typed
`ServerSentEvent` frames across thread boundaries via `loop.call_soon_threadsafe` into
an `asyncio.Queue`, yielding real-time events to connected SSE clients with zero blocking.
"""

from __future__ import annotations

import asyncio
import json
import threading
from collections.abc import AsyncIterator
from typing import Any

from langgraph.graph.state import CompiledStateGraph
from pydantic import BaseModel
from sse_starlette.sse import ServerSentEvent

from app.agents.state import CommitteeState
from app.persistence.session_store import SessionStore
from app.schemas.api import SSEEventPayload
from app.schemas.scouting import ScoutingReport


def _serialize_delta(node_name: str, delta: dict[str, Any]) -> dict[str, Any]:
    """Convert Pydantic artifacts in a node's state delta into clean JSON-ready dicts."""
    payload: dict[str, Any] = {}
    for key, value in delta.items():
        if key in {"activity_log", "errors"}:
            continue
        if isinstance(value, BaseModel):
            payload[key] = value.model_dump(mode="json")
        elif isinstance(value, list):
            payload[key] = [
                item.model_dump(mode="json") if isinstance(item, BaseModel) else item
                for item in value
            ]
        else:
            payload[key] = value
    return payload


def _make_sse_frame(event_id: int, payload: SSEEventPayload) -> ServerSentEvent:
    return ServerSentEvent(
        id=str(event_id),
        event=payload.event,
        data=json.dumps(payload.model_dump(mode="json"), ensure_ascii=False),
    )


async def stream_scouting_session(
    *,
    graph: CompiledStateGraph,
    session_store: SessionStore,
    thread_id: str,
    raw_request: str,
    save_to_memory: bool = True,
) -> AsyncIterator[ServerSentEvent]:
    """Run a persisted LangGraph committee session and yield real-time SSE frames."""
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[ServerSentEvent | None] = asyncio.Queue()

    session_store.create_or_reset_session(thread_id=thread_id, raw_request=raw_request)

    initial_state: CommitteeState = {
        "raw_request": raw_request,
        "save_to_memory": save_to_memory,
        "revision_count": 0,
        "activity_log": [],
        "errors": [],
    }
    config = {"configurable": {"thread_id": thread_id}}

    def _push(frame: ServerSentEvent | None) -> None:
        loop.call_soon_threadsafe(queue.put_nowait, frame)

    def _worker() -> None:
        seq = 1
        final_report: ScoutingReport | None = None
        report_id: str | None = None
        latest_role: str = "Unknown Role"
        latest_rev: int = 0

        _push(
            _make_sse_frame(
                seq,
                SSEEventPayload(
                    event="session_started",
                    thread_id=thread_id,
                    logs=[f"Session '{thread_id}' initialized."],
                    data={"raw_request": raw_request},
                ),
            )
        )
        seq += 1

        try:
            for step_update in graph.stream(initial_state, config=config, stream_mode="updates"):
                for node_name, delta in step_update.items():
                    if not isinstance(delta, dict):
                        continue

                    if "brief" in delta and delta["brief"] is not None:
                        latest_role = delta["brief"].target_role
                        session_store.update_progress(thread_id, target_role=latest_role)

                    if "revision_count" in delta and delta["revision_count"] is not None:
                        latest_rev = int(delta["revision_count"])
                        session_store.update_progress(thread_id, revision_count=latest_rev)

                    if "final_report" in delta and delta["final_report"] is not None:
                        final_report = delta["final_report"]
                        report_id = delta.get("report_id")

                    node_logs = list(delta.get("activity_log") or [])
                    node_errors = list(delta.get("errors") or [])
                    serialized_data = _serialize_delta(node_name, delta)

                    _push(
                        _make_sse_frame(
                            seq,
                            SSEEventPayload(
                                event="node_completed",
                                thread_id=thread_id,
                                node=node_name,
                                logs=node_logs,
                                errors=node_errors,
                                data=serialized_data,
                            ),
                        )
                    )
                    seq += 1

            if final_report is not None:
                top_name = (
                    final_report.recommendations[0].player_name
                    if final_report.recommendations
                    else None
                )
                session_store.mark_completed(
                    thread_id,
                    report_id=report_id,
                    target_role=final_report.brief.target_role,
                    revision_count=final_report.revision_count,
                    top_recommendation=top_name,
                )
                _push(
                    _make_sse_frame(
                        seq,
                        SSEEventPayload(
                            event="report_ready",
                            thread_id=thread_id,
                            node="report_synthesizer",
                            logs=[f"Final ScoutingReport '{report_id}' ready."],
                            data={
                                "report_id": report_id,
                                "report": final_report.model_dump(mode="json"),
                            },
                        ),
                    )
                )
                seq += 1

            _push(
                _make_sse_frame(
                    seq,
                    SSEEventPayload(
                        event="done",
                        thread_id=thread_id,
                        logs=["Stream finished."],
                        data={"status": "completed", "report_id": report_id},
                    ),
                )
            )
        except Exception as exc:
            session_store.mark_failed(thread_id, str(exc))
            _push(
                _make_sse_frame(
                    seq,
                    SSEEventPayload(
                        event="error",
                        thread_id=thread_id,
                        errors=[str(exc)],
                        data={"error_type": type(exc).__name__, "detail": str(exc)},
                    ),
                )
            )
        finally:
            _push(None)

    worker_thread = threading.Thread(
        target=_worker,
        name=f"xgscout-sse-{thread_id}",
        daemon=True,
    )
    worker_thread.start()

    while True:
        item = await queue.get()
        if item is None:
            break
        yield item
