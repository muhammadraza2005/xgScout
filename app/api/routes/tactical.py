"""FastAPI routes for V2 Matchday Opposition Tactical Briefing & 96-Club Squad Explorer."""

from __future__ import annotations

import asyncio
import json
import threading
import uuid
from collections.abc import AsyncIterator
from typing import Any

from fastapi import APIRouter, Depends, HTTPException
from sse_starlette.sse import EventSourceResponse, ServerSentEvent

from app.agents.tactical_graph import TacticalBriefingState
from app.api.deps import AppRuntime, get_runtime
from app.api.streaming import _serialize_delta
from app.schemas.api import (
    MatchdayBriefingResponse,
    MatchdayBriefRequest,
    SSEEventPayload,
)
from app.schemas.tactical import MatchdayTacticalBriefing
from app.tools.sql_tools import get_squad_tactical_profile, list_squads

router = APIRouter(prefix="/tactical", tags=["Matchday Tactical Briefing (V2)"])


@router.get("/squads")
async def api_list_squads(league: str | None = None) -> dict[str, Any]:
    """List all 96 Top-5 European League clubs with squad size, goals, and total market value."""
    squads = await asyncio.to_thread(list_squads, league=league)
    return {"count": len(squads), "squads": squads}


@router.get("/squads/{squad_name}")
async def api_get_squad_profile(squad_name: str) -> dict[str, Any]:
    """Return a deterministic SQLite tactical snapshot, core XI, progression hubs & triggers."""
    profile = await asyncio.to_thread(get_squad_tactical_profile, squad_name=squad_name)
    if not profile.get("found"):
        raise HTTPException(
            status_code=404,
            detail={
                "message": f"Squad '{squad_name}' not found in scouting.db.",
                "suggestions": profile.get("suggestions", []),
            },
        )
    return profile


@router.post("/briefing/run", response_model=MatchdayBriefingResponse)
async def api_run_matchday_briefing(
    payload: MatchdayBriefRequest,
    runtime: AppRuntime = Depends(get_runtime),
) -> MatchdayBriefingResponse:
    """Execute the multi-agent Matchday Opposition Tactical Briefing workflow synchronously."""
    runtime.ensure_llm_available()

    thread_id = f"matchday_{uuid.uuid4().hex[:10]}"
    graph = runtime.get_tactical_graph(fetch_live_feeds=payload.fetch_live_feeds)

    initial_state: TacticalBriefingState = {
        "opponent_squad": payload.opponent_squad,
        "our_squad": payload.our_squad,
        "our_formation": payload.our_formation,
        "tactical_focus": payload.tactical_focus,
        "activity_log": [],
        "errors": [],
    }
    state_out: dict[str, Any] = await asyncio.to_thread(graph.invoke, initial_state)
    briefing: MatchdayTacticalBriefing = state_out["final_briefing"]

    return MatchdayBriefingResponse(
        thread_id=thread_id,
        activity_log=list(state_out.get("activity_log") or []),
        briefing=briefing,
    )


async def _stream_tactical_briefing(
    *,
    runtime: AppRuntime,
    thread_id: str,
    payload: MatchdayBriefRequest,
) -> AsyncIterator[ServerSentEvent]:
    loop = asyncio.get_running_loop()
    queue: asyncio.Queue[ServerSentEvent | None] = asyncio.Queue()
    graph = runtime.get_tactical_graph(fetch_live_feeds=payload.fetch_live_feeds)

    initial_state: TacticalBriefingState = {
        "opponent_squad": payload.opponent_squad,
        "our_squad": payload.our_squad,
        "our_formation": payload.our_formation,
        "tactical_focus": payload.tactical_focus,
        "activity_log": [],
        "errors": [],
    }

    def _emit(seq: int, event_payload: SSEEventPayload) -> None:
        frame = ServerSentEvent(
            id=str(seq),
            event=event_payload.event,
            data=json.dumps(event_payload.model_dump(mode="json"), ensure_ascii=False),
        )
        loop.call_soon_threadsafe(queue.put_nowait, frame)

    def _worker() -> None:
        seq = 1
        final_briefing: MatchdayTacticalBriefing | None = None
        _emit(
            seq,
            SSEEventPayload(
                event="session_started",
                thread_id=thread_id,
                logs=[f"Matchday briefing vs '{payload.opponent_squad}' initialized."],
                data={"opponent_squad": payload.opponent_squad, "our_formation": payload.our_formation},
            ),
        )
        seq += 1
        try:
            for step_update in graph.stream(initial_state, stream_mode="updates"):
                for node_name, delta in step_update.items():
                    if not isinstance(delta, dict):
                        continue
                    if "final_briefing" in delta and delta["final_briefing"] is not None:
                        final_briefing = delta["final_briefing"]

                    _emit(
                        seq,
                        SSEEventPayload(
                            event="node_completed",
                            thread_id=thread_id,
                            node=node_name,
                            logs=list(delta.get("activity_log") or []),
                            errors=list(delta.get("errors") or []),
                            data=_serialize_delta(node_name, delta),
                        ),
                    )
                    seq += 1

            if final_briefing is not None:
                _emit(
                    seq,
                    SSEEventPayload(
                        event="briefing_ready",
                        thread_id=thread_id,
                        node="head_analyst_synthesizer",
                        logs=[f"Matchday Tactical Briefing vs {final_briefing.opponent_squad} ready."],
                        data={"briefing": final_briefing.model_dump(mode="json")},
                    ),
                )
                seq += 1

            _emit(
                seq,
                SSEEventPayload(
                    event="done",
                    thread_id=thread_id,
                    logs=["Matchday briefing stream finished."],
                    data={"status": "completed"},
                ),
            )
        except Exception as exc:
            _emit(
                seq,
                SSEEventPayload(
                    event="error",
                    thread_id=thread_id,
                    errors=[str(exc)],
                    data={"error_type": type(exc).__name__, "detail": str(exc)},
                ),
            )
        finally:
            loop.call_soon_threadsafe(queue.put_nowait, None)

    threading.Thread(target=_worker, name=f"xgscout-tactical-{thread_id}", daemon=True).start()
    while True:
        item = await queue.get()
        if item is None:
            break
        yield item


@router.post("/briefing/stream")
async def api_stream_matchday_briefing(
    payload: MatchdayBriefRequest,
    runtime: AppRuntime = Depends(get_runtime),
) -> EventSourceResponse:
    """Stream real-time Matchday Opposition Tactical Briefing execution over SSE."""
    runtime.ensure_llm_available()
    thread_id = f"matchday_{uuid.uuid4().hex[:10]}"

    return EventSourceResponse(
        _stream_tactical_briefing(runtime=runtime, thread_id=thread_id, payload=payload),
        headers={
            "Cache-Control": "no-cache",
            "X-Accel-Buffering": "no",
            "X-Thread-ID": thread_id,
        },
    )
