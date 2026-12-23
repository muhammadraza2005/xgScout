"""Nodes 4 & 5: Sporting Director Critic (reflection loop gate) & Report Synthesizer."""

from __future__ import annotations

import json
import uuid
from typing import Any, Callable

from app.agents.llm import CommitteeLLMBackend
from app.agents.prompts import (
    REPORT_SYNTHESIZER_SYSTEM_PROMPT,
    SPORTING_DIRECTOR_CRITIC_SYSTEM_PROMPT,
)
from app.agents.state import CommitteeState, MAX_REVISIONS, ReportSynthesisOutput
from app.schemas.scouting import (
    DirectorReview,
    MarketRiskAssessment,
    PlayerCandidate,
    RecommendedTarget,
    ScoutingBrief,
    ScoutingReport,
    TacticalEvaluation,
)
from app.tools.rag_tools import save_scouting_report_to_memory


def _deterministic_constraint_audit(
    brief: ScoutingBrief,
    candidates: list[PlayerCandidate],
) -> list[str]:
    """Check shortlisted candidates against hard numerical constraints in `ScoutingBrief`."""
    violations: list[str] = []
    if not candidates:
        violations.append("Candidate shortlist is empty.")
        return violations

    for c in candidates:
        if (
            brief.max_market_value_eur_m is not None
            and c.market_value_eur_m is not None
            and c.market_value_eur_m > brief.max_market_value_eur_m
        ):
            violations.append(
                f"{c.player_name} market value (€{c.market_value_eur_m}M) exceeds budget cap "
                f"(€{brief.max_market_value_eur_m}M)."
            )
        if (
            brief.max_age is not None
            and c.age is not None
            and c.age > brief.max_age
        ):
            violations.append(
                f"{c.player_name} age ({c.age}) exceeds max_age ({brief.max_age})."
            )
        if (
            brief.preferred_foot in {"left", "right"}
            and c.foot is not None
            and c.foot.lower() not in {brief.preferred_foot, "both"}
        ):
            violations.append(
                f"{c.player_name} preferred foot ('{c.foot}') mismatches requested '{brief.preferred_foot}'."
            )
    return violations


def make_sporting_director_critic_node(
    backend: CommitteeLLMBackend,
    max_revisions: int = MAX_REVISIONS,
) -> Callable[[CommitteeState], dict[str, Any]]:
    """Create the Sporting Director reflection gate with a `max_revisions` circuit breaker."""

    def sporting_director_critic_node(state: CommitteeState) -> dict[str, Any]:
        brief = state["brief"]
        candidates = state.get("candidates") or []
        tactical_evals = state.get("tactical_evaluations") or []
        market_assessments = state.get("market_assessments") or []
        current_rev = int(state.get("revision_count") or 0)

        hard_violations = _deterministic_constraint_audit(brief, candidates)

        user_prompt = (
            f"Current Revision Round: {current_rev} (Max Allowed Revisions: {max_revisions})\n\n"
            f"Scouting Brief:\n{brief.model_dump_json(indent=2)}\n\n"
            f"Deterministic Hard-Constraint Violations Detected ({len(hard_violations)}):\n"
            f"{json.dumps(hard_violations, ensure_ascii=False, indent=2)}\n\n"
            f"Shortlisted Candidates:\n"
            f"{json.dumps([c.model_dump() for c in candidates], ensure_ascii=False, indent=2)}\n\n"
            f"Tactical Evaluations:\n"
            f"{json.dumps([t.model_dump() for t in tactical_evals], ensure_ascii=False, indent=2)}\n\n"
            f"Market & Risk Assessments:\n"
            f"{json.dumps([m.model_dump() for m in market_assessments], ensure_ascii=False, indent=2)}\n\n"
            "Produce your `DirectorReview` decision."
        )

        review = backend.invoke_structured(
            schema=DirectorReview,
            system_prompt=SPORTING_DIRECTOR_CRITIC_SYSTEM_PROMPT,
            user_prompt=user_prompt,
        )

        # Enforce hard-constraint rejection if deterministic violations exist and budget remains
        if hard_violations and review.approved and current_rev < max_revisions:
            review = DirectorReview(
                approved=False,
                revision_target="data_scout",
                critique_notes=[*review.critique_notes, *hard_violations],
                feedback_instructions=(
                    "Replace candidates violating hard brief constraints: "
                    + "; ".join(hard_violations)
                ),
            )

        if not review.approved:
            if current_rev >= max_revisions:
                # Circuit breaker prevents infinite cyclic loops
                capped_review = review.model_copy(
                    update={
                        "approved": True,
                        "revision_target": "none",
                        "critique_notes": [
                            *review.critique_notes,
                            f"Circuit breaker: finalized after reaching max_revisions={max_revisions}.",
                        ],
                    }
                )
                return {
                    "director_review": capped_review,
                    "revision_count": current_rev,
                    "activity_log": [
                        f"[Sporting Director] Max revisions ({max_revisions}) reached -> "
                        "circuit breaker triggered; proceeding to synthesis with caveats."
                    ],
                }

            target = (
                review.revision_target
                if review.revision_target in {"data_scout", "tactical_analyst", "market_scout"}
                else "data_scout"
            )
            normalized_review = review.model_copy(update={"revision_target": target})
            next_rev = current_rev + 1
            reason = "; ".join(normalized_review.critique_notes) or normalized_review.feedback_instructions
            return {
                "director_review": normalized_review,
                "revision_count": next_rev,
                "activity_log": [
                    f"[Sporting Director] REJECTED shortlist (revision {next_rev}/{max_revisions}) "
                    f"-> looping back to '{target}'. Critique: {reason}"
                ],
            }

        approved_review = review.model_copy(update={"revision_target": "none"})
        return {
            "director_review": approved_review,
            "revision_count": current_rev,
            "activity_log": [
                f"[Sporting Director] APPROVED committee dossier (revisions used: {current_rev})."
            ],
        }

    return sporting_director_critic_node


def route_after_director_review(state: CommitteeState) -> str:
    """Conditional edge router deciding whether to cycle back to a specialist or synthesize."""
    review = state.get("director_review")
    if (
        review is not None
        and not review.approved
        and review.revision_target in {"data_scout", "tactical_analyst", "market_scout"}
    ):
        return review.revision_target
    return "report_synthesizer"


def make_report_synthesizer_node(
    backend: CommitteeLLMBackend,
) -> Callable[[CommitteeState], dict[str, Any]]:
    """Create the final synthesis node producing `ScoutingReport` and writing episodic memory."""

    def report_synthesizer_node(state: CommitteeState) -> dict[str, Any]:
        brief = state["brief"]
        candidates = state.get("candidates") or []
        tactical_evals = state.get("tactical_evaluations") or []
        market_assessments = state.get("market_assessments") or []
        review = state.get("director_review")
        rev_count = int(state.get("revision_count") or 0)
        save_mem = state.get("save_to_memory", True)

        tac_by_name: dict[str, TacticalEvaluation] = {
            t.player_name: t for t in tactical_evals
        }
        mkt_by_name: dict[str, MarketRiskAssessment] = {
            m.player_name: m for m in market_assessments
        }

        user_prompt = (
            f"Scouting Brief:\n{brief.model_dump_json(indent=2)}\n\n"
            f"Revision Rounds Executed: {rev_count}\n"
            f"Sporting Director Notes: {json.dumps(review.critique_notes if review else [], ensure_ascii=False)}\n\n"
            f"Candidates:\n{json.dumps([c.model_dump() for c in candidates], ensure_ascii=False, indent=2)}\n\n"
            f"Tactical Evaluations:\n{json.dumps([t.model_dump() for t in tactical_evals], ensure_ascii=False, indent=2)}\n\n"
            f"Market & Risk Assessments:\n{json.dumps([m.model_dump() for m in market_assessments], ensure_ascii=False, indent=2)}\n\n"
            "Produce the final `ReportSynthesisOutput`."
        )

        synthesis = backend.invoke_structured(
            schema=ReportSynthesisOutput,
            system_prompt=REPORT_SYNTHESIZER_SYSTEM_PROMPT,
            user_prompt=user_prompt,
        )

        verdict_by_lower = {
            v.player_name.strip().lower(): v for v in synthesis.target_verdicts
        }

        scored_items: list[tuple[float, PlayerCandidate, TacticalEvaluation, MarketRiskAssessment, str, str]] = []
        for cand in candidates:
            tac = tac_by_name.get(cand.player_name) or TacticalEvaluation(
                player_name=cand.player_name,
                target_role=brief.target_role,
                tactical_fit_score=7.0,
                system_fit_summary="Aligned with shortlist tactical profile.",
            )
            mkt = mkt_by_name.get(cand.player_name) or MarketRiskAssessment(
                player_name=cand.player_name,
                market_value_eur_m=cand.market_value_eur_m,
                contract_expiration_date=cand.contract_expiration_date,
                value_for_money_score=7.0,
                risk_level="low",
                risk_summary="Standard recruitment risk profile.",
            )

            v = verdict_by_lower.get(cand.player_name.strip().lower())
            if v is not None:
                score = round(float(v.overall_score), 2)
                tier = v.recommendation_tier
                verdict_text = v.executive_verdict
            else:
                score = round((tac.tactical_fit_score * 0.55) + (mkt.value_for_money_score * 0.45), 2)
                tier = (
                    "Priority Sign"
                    if score >= 8.0 and mkt.risk_level != "high"
                    else ("Strong Alternative" if score >= 6.8 else "Monitor / Developmental")
                )
                verdict_text = f"{cand.data_scout_rationale} {tac.system_fit_summary}".strip()

            scored_items.append((score, cand, tac, mkt, tier, verdict_text))

        scored_items.sort(key=lambda item: item[0], reverse=True)

        recommendations: list[RecommendedTarget] = []
        for idx, (score, cand, tac, mkt, tier, verdict_text) in enumerate(scored_items, start=1):
            recommendations.append(
                RecommendedTarget(
                    rank=idx,
                    player_name=cand.player_name,
                    squad=cand.squad,
                    league=cand.league,
                    age=cand.age,
                    market_value_eur_m=cand.market_value_eur_m,
                    overall_score=score,
                    recommendation_tier=tier,  # type: ignore[arg-type]
                    candidate_data=cand,
                    tactical_evaluation=tac,
                    market_risk=mkt,
                    executive_verdict=verdict_text,
                )
            )

        merged_notes = list(dict.fromkeys([
            *(review.critique_notes if review else []),
            *synthesis.rejected_or_flagged_notes,
        ]))

        report = ScoutingReport(
            brief=brief,
            executive_summary=synthesis.executive_summary,
            recommendations=recommendations,
            rejected_or_flagged_notes=merged_notes,
            revision_count=rev_count,
        )

        report_id = state.get("report_id") or f"rpt_{uuid.uuid4().hex[:8]}"
        mem_note = ""
        if save_mem and recommendations:
            save_scouting_report_to_memory(
                report_id=report_id,
                target_role=brief.target_role,
                summary_text=report.executive_summary,
                recommended_players=[r.player_name for r in recommendations],
                max_budget_eur_m=brief.max_market_value_eur_m,
            )
            mem_note = f" (saved to ChromaDB memory as '{report_id}')"

        return {
            "final_report": report,
            "report_id": report_id,
            "activity_log": [
                f"[Report Synthesizer] Compiled final ScoutingReport with "
                f"{len(recommendations)} ranked targets{mem_note}."
            ],
        }

    return report_synthesizer_node
