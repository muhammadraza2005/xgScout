"""Typed Pydantic v2 contracts for FastAPI REST endpoints and SSE streaming events."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from pydantic import BaseModel, Field

from app.schemas.scouting import (
    DirectorReview,
    KnowledgeChunk,
    MarketRiskAssessment,
    PlayerCandidate,
    ScoutingBrief,
    ScoutingReport,
    TacticalEvaluation,
)
from app.schemas.tactical import MatchdayTacticalBriefing


# ---------------------------------------------------------------------------
# System & Diagnostics
# ---------------------------------------------------------------------------


class HealthResponse(BaseModel):
    """Deep health diagnostics across SQLite, ChromaDB, checkpoint DB, and Gemini config."""

    status: Literal["ok", "degraded"] = "ok"
    service: str = "xgScout API"
    version: str = "0.4.0"
    sqlite_players_count: int = 0
    chroma_playbook_chunks: int = 0
    chroma_saved_reports: int = 0
    checkpoint_db_ready: bool = True
    gemini_api_key_configured: bool = False
    gemini_model: str = "gemini-2.5-flash"


class GraphMermaidResponse(BaseModel):
    """Compiled LangGraph topology diagram for visual inspection and UI rendering."""

    nodes: list[str]
    mermaid: str


# ---------------------------------------------------------------------------
# Player & Tactical Knowledge Explorer Requests
# ---------------------------------------------------------------------------


class PlayerCompareRequest(BaseModel):
    """Request body for `POST /api/v1/players/compare`."""

    player_names: list[str] = Field(
        ...,
        min_length=2,
        max_length=6,
        description="2 to 6 player names to compare side-by-side.",
    )
    metrics: list[str] | None = Field(
        default=None,
        description="Optional custom subset of sortable metric column names.",
    )


class KnowledgeIndexRequest(BaseModel):
    """Request body for `POST /api/v1/knowledge/index`."""

    reset: bool = Field(
        default=False,
        description="Whether to drop and recreate the playbooks collection before indexing.",
    )


# ---------------------------------------------------------------------------
# Multi-Agent Scouting Execution, Checkpoints & SSE Streaming
# ---------------------------------------------------------------------------


class ScoutingRunRequest(BaseModel):
    """Request payload to start or resume a multi-agent Recruitment Committee run."""

    brief: str = Field(
        ...,
        min_length=5,
        max_length=2000,
        description="Natural-language football scouting brief.",
    )
    thread_id: str | None = Field(
        default=None,
        description="Optional thread ID for checkpoint persistence; auto-generated if omitted.",
    )
    save_to_memory: bool = Field(
        default=True,
        description="Save finalized ScoutingReport into ChromaDB episodic memory.",
    )
    fetch_live_feeds: bool = Field(
        default=True,
        description="Fetch live FPL availability and Google News RSS headlines during Market Scout step.",
    )


class ScoutingRunResponse(BaseModel):
    """Synchronous JSON response for `POST /api/v1/scouting/run`."""

    thread_id: str
    report_id: str
    status: Literal["completed"] = "completed"
    revision_count: int
    activity_log: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    report: ScoutingReport


class SessionSummary(BaseModel):
    """Lightweight scouting session row returned by `GET /api/v1/scouting/sessions`."""

    thread_id: str
    report_id: str | None = None
    raw_request: str
    target_role: str | None = None
    status: Literal["running", "completed", "failed"]
    revision_count: int = 0
    top_recommendation: str | None = None
    error_message: str | None = None
    created_at: str
    updated_at: str


class SessionDetailResponse(BaseModel):
    """Full persisted thread state restored from SQLite LangGraph checkpoints."""

    session: SessionSummary
    checkpoint_steps: int = 0
    brief: ScoutingBrief | None = None
    candidates: list[PlayerCandidate] = Field(default_factory=list)
    retrieved_knowledge: list[KnowledgeChunk] = Field(default_factory=list)
    tactical_evaluations: list[TacticalEvaluation] = Field(default_factory=list)
    market_assessments: list[MarketRiskAssessment] = Field(default_factory=list)
    director_review: DirectorReview | None = None
    final_report: ScoutingReport | None = None
    activity_log: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)


SSEEventType = Literal[
    "session_started",
    "node_completed",
    "report_ready",
    "briefing_ready",
    "error",
    "done",
]


class MatchdayBriefRequest(BaseModel):
    """Request payload for V2 Matchday Opposition Tactical Briefing."""

    opponent_squad: str = Field(
        ...,
        min_length=2,
        max_length=80,
        description="Opposition club name from Top-5 European Leagues (e.g., 'Arsenal', 'PSG', 'Barcelona').",
    )
    our_squad: str | None = Field(
        default=None,
        description="Optional user club name from Top-5 leagues for comparative matchup context.",
    )
    our_formation: str = Field(
        default="4-3-3",
        max_length=30,
        description="Target tactical shape (e.g., '4-3-3', '4-2-3-1', '3-4-2-1').",
    )
    tactical_focus: str | None = Field(
        default=None,
        max_length=400,
        description="Optional coaching focus (e.g., 'High press their build-up and target left channel').",
    )
    fetch_live_feeds: bool = Field(
        default=True,
        description="Check live FPL availability and Google News injury/team-news headlines.",
    )


class MatchdayBriefingResponse(BaseModel):
    """Synchronous JSON response for `POST /api/v1/tactical/briefing/run`."""

    thread_id: str
    status: Literal["completed"] = "completed"
    activity_log: list[str] = Field(default_factory=list)
    briefing: MatchdayTacticalBriefing


class SSEEventPayload(BaseModel):
    """Structured JSON `data` payload emitted inside each Server-Sent Event frame."""

    event: SSEEventType
    thread_id: str
    node: str | None = None
    timestamp: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    logs: list[str] = Field(default_factory=list)
    errors: list[str] = Field(default_factory=list)
    data: dict[str, Any] = Field(default_factory=dict)
