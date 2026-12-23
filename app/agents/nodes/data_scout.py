"""Node 2: Quantitative Data Scout agent (ReAct SQLite search + anti-hallucination hydration)."""

from __future__ import annotations

import json
from typing import Any, Callable

from app.agents.lc_tools import DATA_SCOUT_TOOLS
from app.agents.llm import CommitteeLLMBackend
from app.agents.prompts import DATA_SCOUT_SYSTEM_PROMPT
from app.agents.state import CommitteeState, DataScoutOutput
from app.schemas.scouting import DirectorReview, PlayerCandidate, ScoutingBrief
from app.tools.sql_tools import get_player_profile, search_players

ROLE_METRIC_KEYS: list[str] = [
    "prog_passes_p90",
    "prog_carries_p90",
    "pass_cmp_pct",
    "tkl_int_p90",
    "recoveries_p90",
    "aerial_won_pct",
    "npxg_p90",
    "xag_p90",
    "sca_p90",
    "succ_takeons_p90",
]


def _default_sort_metric(brief: ScoutingBrief) -> str:
    role_text = f"{brief.target_role} {brief.sub_position or ''} {brief.position or ''}".lower()
    attacking_terms = ("forward", "winger", "striker", "fw", "#9", "#10", "attacking", "lw", "rw")
    if any(term in role_text for term in attacking_terms):
        return "npxg_p90"
    return "prog_passes_p90"


def _extract_verified_metrics(row: dict[str, Any]) -> dict[str, float | int | None]:
    metrics: dict[str, float | int | None] = {}
    for k in ROLE_METRIC_KEYS:
        val = row.get(k)
        if val is not None:
            metrics[k] = val
    return metrics


def _hydrate_candidates_from_sqlite(
    raw_candidates: list[PlayerCandidate],
    fallback_rows: list[dict[str, Any]],
    shortlist_size: int,
) -> tuple[list[PlayerCandidate], list[str]]:
    """Verify every shortlisted candidate against `data/scouting.db` and overwrite ground-truth fields."""
    verified: list[PlayerCandidate] = []
    seen_names: set[str] = set()
    warnings: list[str] = []

    for cand in raw_candidates:
        lookup = get_player_profile(cand.player_name, squad=cand.squad)
        if not lookup.get("found"):
            lookup = get_player_profile(cand.player_name)

        if not lookup.get("found"):
            warnings.append(
                f"[Data Scout Guard] Dropped unverified player '{cand.player_name}' not found in SQLite."
            )
            continue

        row = lookup["player"]
        canonical_name = str(row["player_name"])
        if canonical_name in seen_names:
            continue
        seen_names.add(canonical_name)

        verified_metrics = _extract_verified_metrics(row)
        merged_metrics = {**cand.key_metrics, **verified_metrics}

        verified.append(
            PlayerCandidate(
                player_name=canonical_name,
                squad=str(row["squad"]),
                league=str(row["league"]),
                age=row.get("age"),
                sub_position=row.get("sub_position"),
                foot=row.get("foot"),
                minutes=int(row.get("minutes") or 0),
                market_value_eur_m=row.get("market_value_eur_m"),
                contract_expiration_date=row.get("contract_expiration_date"),
                key_metrics=merged_metrics,
                data_scout_rationale=cand.data_scout_rationale,
            )
        )
        if len(verified) >= shortlist_size:
            break

    # Deterministic fallback if LLM returned fewer verified candidates than available baseline rows
    if not verified and fallback_rows:
        for row in fallback_rows[:shortlist_size]:
            canonical_name = str(row["player_name"])
            if canonical_name in seen_names:
                continue
            seen_names.add(canonical_name)
            verified.append(
                PlayerCandidate(
                    player_name=canonical_name,
                    squad=str(row["squad"]),
                    league=str(row["league"]),
                    age=row.get("age"),
                    sub_position=row.get("sub_position"),
                    foot=row.get("foot"),
                    minutes=int(row.get("minutes") or 0),
                    market_value_eur_m=row.get("market_value_eur_m"),
                    contract_expiration_date=row.get("contract_expiration_date"),
                    key_metrics=_extract_verified_metrics(row),
                    data_scout_rationale="Top statistical match from baseline SQLite filter.",
                )
            )

    return verified, warnings


def make_data_scout_node(
    backend: CommitteeLLMBackend,
) -> Callable[[CommitteeState], dict[str, Any]]:
    """Create the Quantitative Data Scout node."""

    def data_scout_node(state: CommitteeState) -> dict[str, Any]:
        brief = state["brief"]
        review: DirectorReview | None = state.get("director_review")
        rev_count = state.get("revision_count", 0)

        sort_metric = _default_sort_metric(brief)
        league_filter = ", ".join(brief.leagues) if brief.leagues else None

        baseline_rows = search_players(
            position=brief.position,
            sub_position=brief.sub_position,
            max_age=brief.max_age,
            min_minutes=brief.min_minutes,
            max_market_value_eur_m=brief.max_market_value_eur_m,
            league=league_filter,
            preferred_foot=brief.preferred_foot,
            sort_by=sort_metric,
            limit=max(8, brief.shortlist_size * 2),
        )

        # Compact projection of baseline rows to keep token footprint crisp
        compact_baseline = [
            {
                "player_name": r["player_name"],
                "squad": r["squad"],
                "league": r["league"],
                "age": r["age"],
                "sub_position": r["sub_position"],
                "foot": r["foot"],
                "minutes": r["minutes"],
                "market_value_eur_m": r["market_value_eur_m"],
                "contract_expiration_date": r["contract_expiration_date"],
                **_extract_verified_metrics(r),
            }
            for r in baseline_rows
        ]

        revision_banner = ""
        if review and not review.approved and review.feedback_instructions:
            revision_banner = (
                f"\n\nSPORTING DIRECTOR REVISION REQUEST (Round {rev_count}):\n"
                f"- Critiques: {'; '.join(review.critique_notes)}\n"
                f"- Required Action: {review.feedback_instructions}\n"
            )

        user_prompt = (
            f"Scouting Brief:\n{brief.model_dump_json(indent=2)}"
            f"{revision_banner}\n\n"
            f"Initial Baseline SQLite Query (`sort_by='{sort_metric}'`, {len(compact_baseline)} hits):\n"
            f"{json.dumps(compact_baseline, ensure_ascii=False, indent=2)}\n\n"
            f"If the baseline results already contain strong matches for `{brief.shortlist_size}` "
            "candidates, you may compare or finalize directly; if fewer than needed or if Sporting "
            "Director feedback requires different filters/metrics, call `lc_search_players` or "
            "`lc_compare_players` before producing your shortlist."
        )

        scout_output, tool_trace = backend.run_tool_agent_structured(
            schema=DataScoutOutput,
            system_prompt=DATA_SCOUT_SYSTEM_PROMPT,
            user_prompt=user_prompt,
            tools=DATA_SCOUT_TOOLS,
            max_tool_rounds=2,
        )

        verified_candidates, guard_warnings = _hydrate_candidates_from_sqlite(
            raw_candidates=scout_output.candidates,
            fallback_rows=baseline_rows,
            shortlist_size=brief.shortlist_size,
        )

        names_str = ", ".join(c.player_name for c in verified_candidates) or "None"
        trace_note = f" (extra SQL tool calls: {len(tool_trace)})" if tool_trace else ""

        return {
            "candidates": verified_candidates,
            "data_scout_notes": scout_output.search_notes,
            "activity_log": [
                f"[Data Scout] Shortlisted {len(verified_candidates)} SQLite-verified targets: "
                f"{names_str}{trace_note}."
            ],
            "errors": guard_warnings,
        }

    return data_scout_node
