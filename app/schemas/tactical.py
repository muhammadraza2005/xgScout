"""Typed Pydantic v2 contracts for the V2 Matchday Opposition Tactical Briefing workflow."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from pydantic import BaseModel, Field


class KeyThreatNeutralization(BaseModel):
    """Tactical containment plan for one of the opposition's primary statistical threats."""

    player_name: str
    sub_position: str | None = None
    threat_category: str = Field(
        ...,
        description="E.g., 'Primary Goal Threat', 'Build-Up Progression Hub', 'Half-Space Creator'.",
    )
    evidence_metrics: str = Field(
        ...,
        description="Exact SQLite per-90 / percentage stats backing this threat tag.",
    )
    availability_note: str = Field(
        default="Active / No adverse live flag",
        description="Live FPL or Google News injury/availability note.",
    )
    neutralization_plan: str = Field(
        ...,
        description="Specific tactical instruction to isolate, screen, or double this player.",
    )


class OpponentVulnerability(BaseModel):
    """Statistical or structural weakness in the opposition squad and how to exploit it."""

    zone_or_phase: str = Field(
        ...,
        description="Pitch zone or game phase (e.g., 'Left-Channel High Line', 'First-Phase Build-Up').",
    )
    statistical_evidence: str = Field(
        ...,
        description="Grounded evidence from SQLite squad/starter metrics.",
    )
    exploitation_plan: str = Field(
        ...,
        description="Actionable matchday tactical mechanism to target this vulnerability.",
    )


class MatchdayStrategySynthesis(BaseModel):
    """LLM structured output schema synthesized by the Head Tactical Analyst."""

    opponent_style_summary: str
    recommended_approach: str
    in_possession_plan: list[str] = Field(default_factory=list)
    out_of_possession_pressing: list[str] = Field(default_factory=list)
    transition_guardrails: list[str] = Field(default_factory=list)
    key_threats: list[KeyThreatNeutralization] = Field(default_factory=list)
    vulnerabilities: list[OpponentVulnerability] = Field(default_factory=list)


class MatchdayTacticalBriefing(BaseModel):
    """Complete Matchday Tactical Briefing combining SQLite squad stats, RAG playbooks & live news."""

    opponent_squad: str
    opponent_league: str
    our_squad: str | None = None
    our_formation: str = "4-3-3"
    tactical_focus: str | None = None
    tactical_style_tags: list[str] = Field(default_factory=list)
    squad_averages: dict[str, float] = Field(default_factory=dict)
    opponent_style_summary: str
    recommended_approach: str
    in_possession_plan: list[str] = Field(default_factory=list)
    out_of_possession_pressing: list[str] = Field(default_factory=list)
    transition_guardrails: list[str] = Field(default_factory=list)
    key_threats: list[KeyThreatNeutralization] = Field(default_factory=list)
    vulnerabilities: list[OpponentVulnerability] = Field(default_factory=list)
    live_team_news: list[dict[str, Any]] = Field(default_factory=list)
    generated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
