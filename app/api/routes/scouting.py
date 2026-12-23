"""Multi-agent Recruitment Committee execution, live SSE streaming, and session persistence."""

from __future__ import annotations

import asyncio
import uuid
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, Query
from sse_starlette.sse import EventSourceResponse

from app.agents.state import CommitteeState
from app.api.deps import AppRuntime, get_runtime
from app.api.streaming import stream_scouting_session
from app.schemas.api import (
    ScoutingRunRequest,
    ScoutingRunResponse,
    SessionDetailResponse,
    SessionSummary,
)
from app.schemas.scouting import ScoutingReport

router = APIRouter(prefix="/scouting", tags=["Recruitment Committee & SSE"])


@router.post("/run", response_model=ScoutingRunResponse)
async def api_run_scouting(
    payload: ScoutingRunRequest,
    runtime: AppRuntime = Depends(get_runtime),
) -> ScoutingRunResponse:
    """Execute a complete multi-agent scouting session and return the final JSON dossier."""
    runtime.ensure_llm_available()

    thread_id = payload.thread_id or f"thread_{uuid.uuid4().hex[:10]}"
    graph = runtime.get_graph(fetch_live_feeds=payload.fetch_live_feeds)

    await asyncio.to_thread(
        runtime.session_store.create_or_reset_session,
        thread_id,
        payload.brief,
    )

    initial_state: CommitteeState = {
        "raw_request": payload.brief,
        "save_to_memory": payload.save_to_memory,
        "revision_count": 0,
        "activity_log": [],
        "errors": [],
    }
    config = {"configurable": {"thread_id": thread_id}}

    try:
        state_out: dict[str, Any] = await asyncio.to_thread(
            graph.invoke,
            initial_state,
            config,
        )
    except Exception as exc:
        await asyncio.to_thread(runtime.session_store.mark_failed, thread_id, str(exc))
        raise

    report: ScoutingReport = state_out["final_report"]
    report_id = str(state_out.get("report_id") or f"rpt_{uuid.uuid4().hex[:8]}")
    top_target = (
        report.recommendations[0].player_name if report.recommendations else None
    )

    await asyncio.to_thread(
        runtime.session_store.mark_completed,
        thread_id,
        report_id=report_id,
        target_role=report.brief.target_role,
        revision_count=report.revision_count,
        top_recommendation=top_target,
    )

    return ScoutingRunResponse(
        thread_id=thread_id,
        report_id=report_id,
        revision_count=report.revision_count,
        activity_log=list(state_out.get("activity_log") or []),
        errors=list(state_out.get("errors") or []),
        report=report,
    )


@router.post("/stream")
async def api_stream_scouting(
    payload: ScoutingRunRequest,
    runtime: AppRuntime = Depends(get_runtime),
) -> EventSourceResponse:
    """Stream real-time multi-agent deliberations, reflection loops, and dossier via SSE."""
    runtime.ensure_llm_available()

    thread_id = payload.thread_id or f"thread_{uuid.uuid4().hex[:10]}"
    graph = runtime.get_graph(fetch_live_feeds=payload.fetch_live_feeds)

    event_generator = stream_scouting_session(
        graph=graph,
        session_store=runtime.session_store,
        thread_id=thread_id,
        raw_request=payload.brief,
        save_to_memory=payload.save_to_memory,
    )
    return EventSourceResponse(
        event_generator,
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "X-Thread-ID": thread_id,
        },
    )


@router.get("/sessions", response_model=list[SessionSummary])
async def api_list_sessions(
    limit: int = Query(default=25, ge=1, le=100),
    runtime: AppRuntime = Depends(get_runtime),
) -> list[SessionSummary]:
    """List recent scouting committee runs persisted in SQLite."""
    rows = await asyncio.to_thread(runtime.session_store.list_sessions, limit)
    return [SessionSummary.model_validate(r) for r in rows]


def _load_persisted_session_detail(
    runtime: AppRuntime,
    thread_id: str,
) -> SessionDetailResponse | None:
    meta = runtime.session_store.get_session(thread_id)
    if meta is None:
        return None

    config = {"configurable": {"thread_id": thread_id}}
    snapshot = runtime.default_graph.get_state(config)
    history = list(runtime.default_graph.get_state_history(config))
    vals: dict[str, Any] = snapshot.values if snapshot and snapshot.values else {}

    return SessionDetailResponse(
        session=SessionSummary.model_validate(meta),
        checkpoint_steps=len(history),
        brief=vals.get("brief"),
        candidates=list(vals.get("candidates") or []),
        retrieved_knowledge=list(vals.get("retrieved_knowledge") or []),
        tactical_evaluations=list(vals.get("tactical_evaluations") or []),
        market_assessments=list(vals.get("market_assessments") or []),
        director_review=vals.get("director_review"),
        final_report=vals.get("final_report"),
        activity_log=list(vals.get("activity_log") or []),
        errors=list(vals.get("errors") or []),
    )


@router.get("/sessions/{thread_id}", response_model=SessionDetailResponse)
async def api_get_session_detail(
    thread_id: str,
    runtime: AppRuntime = Depends(get_runtime),
) -> SessionDetailResponse:
    """Restore a scouting session's full LangGraph state and checkpoint history from SQLite."""
    detail = await asyncio.to_thread(_load_persisted_session_detail, runtime, thread_id)
    if detail is None:
        raise HTTPException(
            status_code=404,
            detail=f"Scouting session '{thread_id}' not found.",
        )
    return detail


@router.delete("/sessions/{thread_id}")
async def api_delete_session(
    thread_id: str,
    runtime: AppRuntime = Depends(get_runtime),
) -> dict[str, Any]:
    """Delete a persisted scouting session and its SQLite checkpoint blobs."""
    deleted = await asyncio.to_thread(runtime.session_store.delete_session, thread_id)
    if not deleted:
        raise HTTPException(
            status_code=404,
            detail=f"Scouting session '{thread_id}' not found.",
        )
    return {"deleted": True, "thread_id": thread_id}
