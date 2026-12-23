"""LangGraph shared state and structured LLM output wrappers for the Recruitment Committee."""

from __future__ import annotations

import operator
from typing import Annotated, Literal, TypedDict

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

MAX_REVISIONS: int = 2


# ---------------------------------------------------------------------------
# Top-Level Pydantic Wrapper Schemas for Gemini `.with_structured_output()`
# (Gemini JSON Schema requires a top-level object rather than a bare JSON array)
# ---------------------------------------------------------------------------


class DataScoutOutput(BaseModel):
    """Structured shortlist emitted by the Quantitative Data Scout agent."""

    candidates: list[PlayerCandidate] = Field(
        default_factory=list,
        description="Shortlisted players grounded strictly in SQLite query results.",
    )
    search_notes: str = Field(
        default="",
        description="Brief explanation of filters applied or trade-offs made.",
    )


class TacticalAnalystOutput(BaseModel):
    """Structured evaluations emitted by the Tactical Fit Analyst agent."""

    evaluations: list[TacticalEvaluation] = Field(
        default_factory=list,
        description="One tactical evaluation per shortlisted candidate.",
    )


class MarketScoutOutput(BaseModel):
    """Structured financial & injury risk assessments emitted by the Market & Risk Scout."""

    assessments: list[MarketRiskAssessment] = Field(
        default_factory=list,
        description="One market, contract, and live-news risk assessment per shortlisted candidate.",
    )


class SynthesisTargetVerdict(BaseModel):
    """Synthesized score, tier, and executive verdict for a single shortlisted candidate."""

    player_name: str
    overall_score: float = Field(..., ge=0.0, le=10.0)
    recommendation_tier: Literal[
        "Priority Sign",
        "Strong Alternative",
        "Monitor / Developmental",
    ]
    executive_verdict: str


class ReportSynthesisOutput(BaseModel):
    """Structured executive synthesis emitted by the Chief Scout / Report Synthesizer."""

    executive_summary: str
    target_verdicts: list[SynthesisTargetVerdict] = Field(default_factory=list)
    rejected_or_flagged_notes: list[str] = Field(default_factory=list)


# ---------------------------------------------------------------------------
# LangGraph Shared State (`CommitteeState`)
# ---------------------------------------------------------------------------


class CommitteeState(TypedDict, total=False):
    """Shared graph state flowing through the xgScout LangGraph Recruitment Committee.

    Note on reducers:
    `activity_log` and `errors` use `Annotated[list[str], operator.add]` so parallel
    branches (`tactical_analyst` and `market_risk_scout`) can append log entries in the
    same LangGraph superstep without colliding on state writes.
    """

    # Input
    raw_request: str
    save_to_memory: bool

    # Node 1: Brief Parser
    brief: ScoutingBrief

    # Node 2: Quantitative Data Scout
    candidates: list[PlayerCandidate]
    data_scout_notes: str

    # Node 3a (Parallel): Tactical Fit Analyst
    retrieved_knowledge: list[KnowledgeChunk]
    tactical_evaluations: list[TacticalEvaluation]

    # Node 3b (Parallel): Market & Risk Scout
    market_assessments: list[MarketRiskAssessment]

    # Node 4: Sporting Director Critic / Reflection Gate
    director_review: DirectorReview
    revision_count: int

    # Node 5: Final Report Synthesizer
    final_report: ScoutingReport
    report_id: str

    # Append-only telemetry & error streams (safe across parallel supersteps)
    activity_log: Annotated[list[str], operator.add]
    errors: Annotated[list[str], operator.add]
