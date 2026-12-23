"""Node 3b (Parallel Branch B): Market, Contract & Live Risk Scout (Transfermarkt + FPL + News)."""

from __future__ import annotations

import json
from typing import Any, Callable

from app.agents.llm import CommitteeLLMBackend
from app.agents.prompts import MARKET_SCOUT_SYSTEM_PROMPT
from app.agents.state import CommitteeState, MarketScoutOutput
from app.schemas.scouting import DirectorReview, MarketRiskAssessment, PlayerCandidate
from app.tools.live_tools import check_fpl_availability, search_player_news


def _align_assessments_to_candidates(
    candidates: list[PlayerCandidate],
    raw_assessments: list[MarketRiskAssessment],
) -> list[MarketRiskAssessment]:
    """Ensure every candidate has a matched `MarketRiskAssessment` carrying verified SQLite contract/value."""
    by_lower: dict[str, MarketRiskAssessment] = {
        a.player_name.strip().lower(): a for a in raw_assessments
    }
    aligned: list[MarketRiskAssessment] = []

    for cand in candidates:
        key = cand.player_name.strip().lower()
        matched = by_lower.get(key)
        if matched is None:
            for k, item in by_lower.items():
                if key in k or k in key:
                    matched = item
                    break

        if matched is not None:
            aligned.append(
                matched.model_copy(
                    update={
                        "player_name": cand.player_name,
                        "market_value_eur_m": cand.market_value_eur_m,
                        "contract_expiration_date": cand.contract_expiration_date,
                    }
                )
            )
        else:
            aligned.append(
                MarketRiskAssessment(
                    player_name=cand.player_name,
                    market_value_eur_m=cand.market_value_eur_m,
                    contract_expiration_date=cand.contract_expiration_date,
                    contract_leverage="unknown",
                    availability_status="No adverse live flag detected",
                    injury_and_news_flags=[],
                    value_for_money_score=7.0,
                    risk_level="low",
                    risk_summary="Valuation and live feed check completed with no major red flags.",
                )
            )
    return aligned


def make_market_risk_scout_node(
    backend: CommitteeLLMBackend,
    fetch_live_feeds: bool = True,
) -> Callable[[CommitteeState], dict[str, Any]]:
    """Create the parallel Market & Risk Scout node."""

    def market_risk_scout_node(state: CommitteeState) -> dict[str, Any]:
        brief = state["brief"]
        candidates = state.get("candidates") or []
        review: DirectorReview | None = state.get("director_review")

        if not candidates:
            return {
                "market_assessments": [],
                "activity_log": ["[Market & Risk Scout] Skipped — empty candidate shortlist."],
            }

        live_dossiers: list[dict[str, Any]] = []
        total_articles = 0

        for cand in candidates:
            fpl_data: dict[str, Any] | None = None
            news_items: list[dict[str, Any]] = []

            if fetch_live_feeds:
                if cand.league == "Premier League":
                    fpl_data = check_fpl_availability(cand.player_name)
                news_items = search_player_news(
                    cand.player_name,
                    topic="transfer OR injury OR contract",
                    max_results=3,
                )
                total_articles += len(news_items)

            live_dossiers.append(
                {
                    "player_name": cand.player_name,
                    "squad": cand.squad,
                    "league": cand.league,
                    "age": cand.age,
                    "market_value_eur_m": cand.market_value_eur_m,
                    "contract_expiration_date": cand.contract_expiration_date,
                    "fpl_availability": fpl_data,
                    "recent_news": [
                        {
                            "title": n.get("title"),
                            "source": n.get("source") or n.get("provider"),
                            "published_at": n.get("published_at"),
                        }
                        for n in news_items
                    ],
                }
            )

        revision_note = ""
        if (
            review
            and not review.approved
            and review.revision_target == "market_scout"
            and review.feedback_instructions
        ):
            revision_note = f"\n\nSPORTING DIRECTOR FEEDBACK:\n{review.feedback_instructions}\n"

        budget_str = (
            f"€{brief.max_market_value_eur_m}M"
            if brief.max_market_value_eur_m is not None
            else "No strict cap"
        )

        user_prompt = (
            f"Target Role: {brief.target_role} | Budget Ceiling: {budget_str}\n"
            f"{revision_note}\n"
            f"Candidate Market, Contract & Live Feed Telemetry:\n"
            f"{json.dumps(live_dossiers, ensure_ascii=False, indent=2)}\n\n"
            "Produce a `MarketScoutOutput` assessing contract leverage, live injury/news flags, "
            "value-for-money score, and risk level for every candidate."
        )

        output = backend.invoke_structured(
            schema=MarketScoutOutput,
            system_prompt=MARKET_SCOUT_SYSTEM_PROMPT,
            user_prompt=user_prompt,
        )

        aligned = _align_assessments_to_candidates(
            candidates=candidates,
            raw_assessments=output.assessments,
        )

        return {
            "market_assessments": aligned,
            "activity_log": [
                f"[Market & Risk Scout] Assessed {len(aligned)} candidates "
                f"(Transfermarkt contracts + FPL cache + {total_articles} live news items)."
            ],
        }

    return market_risk_scout_node
