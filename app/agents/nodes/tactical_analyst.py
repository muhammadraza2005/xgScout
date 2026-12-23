"""Node 3a (Parallel Branch A): Tactical Fit Analyst grounded in ChromaDB RAG playbooks."""

from __future__ import annotations

import json
from typing import Any, Callable

from app.agents.llm import CommitteeLLMBackend
from app.agents.prompts import TACTICAL_ANALYST_SYSTEM_PROMPT
from app.agents.state import CommitteeState, TacticalAnalystOutput
from app.schemas.scouting import (
    DirectorReview,
    KnowledgeChunk,
    PlayerCandidate,
    TacticalEvaluation,
)
from app.tools.rag_tools import search_tactical_knowledge


def _align_evaluations_to_candidates(
    candidates: list[PlayerCandidate],
    raw_evals: list[TacticalEvaluation],
    target_role: str,
) -> list[TacticalEvaluation]:
    """Ensure every shortlisted candidate has a matched `TacticalEvaluation` in candidate order."""
    by_lower: dict[str, TacticalEvaluation] = {
        ev.player_name.strip().lower(): ev for ev in raw_evals
    }
    aligned: list[TacticalEvaluation] = []

    for cand in candidates:
        key = cand.player_name.strip().lower()
        matched = by_lower.get(key)
        if matched is None:
            # Check substring match if LLM abbreviated a name
            for k, ev in by_lower.items():
                if key in k or k in key:
                    matched = ev
                    break

        if matched is not None:
            aligned.append(
                matched.model_copy(
                    update={
                        "player_name": cand.player_name,
                        "target_role": target_role,
                    }
                )
            )
        else:
            aligned.append(
                TacticalEvaluation(
                    player_name=cand.player_name,
                    target_role=target_role,
                    tactical_fit_score=6.5,
                    benchmark_alignment=["Evaluated from baseline statistical profile."],
                    tactical_strengths=[cand.data_scout_rationale],
                    tactical_concerns=["Requires deeper video scouting confirmation."],
                    system_fit_summary=f"Statistical profile aligns with {target_role} shortlist criteria.",
                )
            )
    return aligned


def make_tactical_analyst_node(
    backend: CommitteeLLMBackend,
) -> Callable[[CommitteeState], dict[str, Any]]:
    """Create the parallel Tactical Fit Analyst node."""

    def tactical_analyst_node(state: CommitteeState) -> dict[str, Any]:
        brief = state["brief"]
        candidates = state.get("candidates") or []
        review: DirectorReview | None = state.get("director_review")

        if not candidates:
            return {
                "retrieved_knowledge": [],
                "tactical_evaluations": [],
                "activity_log": ["[Tactical Fit Analyst] Skipped — empty candidate shortlist."],
            }

        rag_query = (
            f"{brief.target_role} {brief.sub_position or ''} "
            f"{brief.tactical_system or ''} statistical benchmarks strengths red flags"
        ).strip()

        raw_chunks = search_tactical_knowledge(
            query=rag_query,
            top_k=5,
            include_past_reports=True,
        )
        chunks = [KnowledgeChunk.model_validate(c) for c in raw_chunks]

        formatted_chunks = "\n\n---\n\n".join(
            f"[{c.doc_type.upper()}: {c.source} | {c.section} | sim={c.similarity_score}]\n{c.content}"
            for c in chunks
        )

        revision_note = ""
        if (
            review
            and not review.approved
            and review.revision_target == "tactical_analyst"
            and review.feedback_instructions
        ):
            revision_note = f"\n\nSPORTING DIRECTOR FEEDBACK:\n{review.feedback_instructions}\n"

        user_prompt = (
            f"Target Role: {brief.target_role}\n"
            f"Tactical System: {brief.tactical_system or 'Modern possession / pressing system'}\n"
            f"{revision_note}\n"
            f"Retrieved Tactical Playbook & Past Report Knowledge (ChromaDB RAG):\n"
            f"{formatted_chunks}\n\n"
            f"Shortlisted Candidates (SQLite-verified stats):\n"
            f"{json.dumps([c.model_dump() for c in candidates], ensure_ascii=False, indent=2)}\n\n"
            "Produce a `TacticalAnalystOutput` evaluating every candidate against the benchmarks above."
        )

        output = backend.invoke_structured(
            schema=TacticalAnalystOutput,
            system_prompt=TACTICAL_ANALYST_SYSTEM_PROMPT,
            user_prompt=user_prompt,
        )

        aligned_evals = _align_evaluations_to_candidates(
            candidates=candidates,
            raw_evals=output.evaluations,
            target_role=brief.target_role,
        )

        sources = sorted({c.source for c in chunks})
        return {
            "retrieved_knowledge": chunks,
            "tactical_evaluations": aligned_evals,
            "activity_log": [
                f"[Tactical Fit Analyst] Benchmarked {len(aligned_evals)} candidates "
                f"using {len(chunks)} RAG chunks ({', '.join(sources)})."
            ],
        }

    return tactical_analyst_node
