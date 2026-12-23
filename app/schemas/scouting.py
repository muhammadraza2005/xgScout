"""Typed Pydantic v2 schemas for xgScout tools, multi-agent state, and FastAPI."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field


# ---------------------------------------------------------------------------
# 1. Input Brief Contract
# ---------------------------------------------------------------------------


class ScoutingBrief(BaseModel):
    """Structured recruitment brief parsed from a user or Sporting Director query."""

    raw_request: str = Field(
        ...,
        description="Original natural-language scouting request.",
    )
    target_role: str = Field(
        ...,
        description="Tactical role title (e.g., 'High-Line Ball-Playing Center-Back').",
    )
    position: str | None = Field(
        default=None,
        description="Broad FBref position code ('DF', 'MF', 'FW', 'GK').",
    )
    sub_position: str | None = Field(
        default=None,
        description="Specific Transfermarkt sub-position (e.g., 'Centre-Back', 'Defensive Midfield').",
    )
    max_age: int | None = Field(
        default=None,
        ge=15,
        le=45,
        description="Maximum player age ceiling.",
    )
    min_minutes: int = Field(
        default=900,
        ge=0,
        description="Minimum league minutes played to avoid small-sample noise.",
    )
    max_market_value_eur_m: float | None = Field(
        default=None,
        ge=0.0,
        description="Maximum Transfermarkt market value in EUR millions.",
    )
    preferred_foot: Literal["left", "right", "both"] | None = Field(
        default=None,
        description="Optional preferred foot requirement.",
    )
    leagues: list[str] = Field(
        default_factory=list,
        description="Optional subset of Top-5 European leagues to search.",
    )
    tactical_system: str | None = Field(
        default=None,
        description="Target tactical system context (e.g., 'High-pressing 4-3-3').",
    )
    shortlist_size: int = Field(
        default=3,
        ge=1,
        le=10,
        description="Number of final players to recommend.",
    )


# ---------------------------------------------------------------------------
# 2. Tool Return Contracts (SQLite, ChromaDB RAG, Live APIs)
# ---------------------------------------------------------------------------


class PlayerProfile(BaseModel):
    """Full quantitative and contractual record for a player from data/scouting.db."""

    player_name: str
    name_key: str | None = None
    nation: str | None = None
    pos_group: str | None = None
    sub_position: str | None = None
    squad: str
    league: str
    age: float | None = None
    born_year: float | None = None
    foot: str | None = None
    height_in_cm: float | None = None

    # Playing time
    matches_played: int = 0
    starts: int = 0
    minutes: int = 0
    nineties: float | None = None

    # Attacking
    goals: int = 0
    assists: int = 0
    xg: float | None = None
    npxg: float | None = None
    xag: float | None = None
    xg_p90: float | None = None
    npxg_p90: float | None = None
    xag_p90: float | None = None
    shots_p90: float | None = None

    # Progression & chance creation
    prog_passes_p90: float | None = None
    prog_carries_p90: float | None = None
    prog_receptions_p90: float | None = None
    passes_att_p90: float | None = None
    pass_cmp_pct: float | None = None
    key_passes_p90: float | None = None
    sca_p90: float | None = None
    gca_p90: float | None = None

    # Possession & 1v1
    touches_p90: float | None = None
    succ_takeons_p90: float | None = None

    # Defending & aerials
    tackles_p90: float | None = None
    interceptions_p90: float | None = None
    tkl_int_p90: float | None = None
    clearances_p90: float | None = None
    recoveries_p90: float | None = None
    aerial_won_pct: float | None = None

    # Discipline
    yellow_cards: int = 0
    red_cards: int = 0

    # Market & contract
    market_value_eur_m: float | None = None
    market_value_in_eur: float | None = None
    highest_market_value_in_eur: float | None = None
    contract_expiration_date: str | None = None
    tm_url: str | None = None


class KnowledgeChunk(BaseModel):
    """Semantic chunk retrieved from ChromaDB (tactical playbook or past scouting report)."""

    chunk_id: str
    source: str
    doc_type: Literal["playbook", "past_report"] = "playbook"
    role_title: str = ""
    section: str = ""
    content: str
    similarity_score: float = Field(
        ...,
        description="Normalized similarity score (higher means closer semantic match).",
    )


class FPLAvailability(BaseModel):
    """Live Premier League player availability and injury status from official FPL API."""

    found: bool
    query_name: str
    player_name: str | None = None
    team: str | None = None
    status: str | None = None
    status_label: str | None = None
    chance_of_playing_next_round: int | None = None
    news: str = ""
    news_added: str | None = None
    fpl_minutes: int | None = None
    form: str | None = None
    note: str | None = None


class NewsArticle(BaseModel):
    """Live transfer, injury, or performance news item from Google News RSS or web fallback."""

    title: str
    url: str
    published_at: str | None = None
    source: str | None = None
    snippet: str | None = None
    provider: Literal["google_news_rss", "ddgs_yahoo"] = "google_news_rss"


# ---------------------------------------------------------------------------
# 3. Multi-Agent Recruitment Committee Contracts (Module 3)
# ---------------------------------------------------------------------------


class PlayerCandidate(BaseModel):
    """Shortlisted candidate surfaced by the quantitative Data Scout agent."""

    player_name: str
    squad: str
    league: str
    age: float | None = None
    sub_position: str | None = None
    foot: str | None = None
    minutes: int
    market_value_eur_m: float | None = None
    contract_expiration_date: str | None = None
    key_metrics: dict[str, float | int | None] = Field(
        default_factory=dict,
        description="Role-specific per-90 and percentage metrics supporting selection.",
    )
    data_scout_rationale: str


class TacticalEvaluation(BaseModel):
    """Qualitative & benchmark evaluation produced by the Tactical Fit Analyst agent."""

    player_name: str
    target_role: str
    tactical_fit_score: float = Field(..., ge=0.0, le=10.0)
    benchmark_alignment: list[str] = Field(
        default_factory=list,
        description="Specific comparisons against retrieved tactical playbook benchmarks.",
    )
    tactical_strengths: list[str] = Field(default_factory=list)
    tactical_concerns: list[str] = Field(default_factory=list)
    system_fit_summary: str


class MarketRiskAssessment(BaseModel):
    """Financial, contract, and live injury/transfer evaluation by the Market & Risk Scout."""

    player_name: str
    market_value_eur_m: float | None = None
    contract_expiration_date: str | None = None
    contract_leverage: Literal[
        "high_leverage_expiring",
        "moderate",
        "locked_long_term",
        "unknown",
    ] = "unknown"
    availability_status: str = "Unknown (non-EPL or no injury flag)"
    injury_and_news_flags: list[str] = Field(default_factory=list)
    value_for_money_score: float = Field(..., ge=0.0, le=10.0)
    risk_level: Literal["low", "medium", "high"] = "low"
    risk_summary: str


class DirectorReview(BaseModel):
    """Sporting Director reflection gate deciding whether to approve or request a revision loop."""

    approved: bool
    revision_target: Literal[
        "none",
        "data_scout",
        "tactical_analyst",
        "market_scout",
    ] = "none"
    critique_notes: list[str] = Field(default_factory=list)
    feedback_instructions: str = ""


class RecommendedTarget(BaseModel):
    """Synthesized dossier for a final recommended recruitment target."""

    rank: int = Field(..., ge=1)
    player_name: str
    squad: str
    league: str
    age: float | None = None
    market_value_eur_m: float | None = None
    overall_score: float = Field(..., ge=0.0, le=10.0)
    recommendation_tier: Literal[
        "Priority Sign",
        "Strong Alternative",
        "Monitor / Developmental",
    ]
    candidate_data: PlayerCandidate
    tactical_evaluation: TacticalEvaluation
    market_risk: MarketRiskAssessment
    executive_verdict: str


class ScoutingReport(BaseModel):
    """Final multi-agent committee recruitment dossier."""

    brief: ScoutingBrief
    executive_summary: str
    recommendations: list[RecommendedTarget]
    rejected_or_flagged_notes: list[str] = Field(default_factory=list)
    revision_count: int = 0
    generated_at: datetime = Field(
        default_factory=lambda: datetime.now(timezone.utc)
    )
