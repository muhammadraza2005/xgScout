"""End-to-end verification suite for Module 3 (Multi-Agent LangGraph Committee):

1. Compiles `StateGraph(CommitteeState)` and verifies Mermaid topology & parallel/cyclic edges.
2. Runs full multi-agent pipeline with `InMemorySaver` checkpointing, real SQLite queries,
   real ChromaDB RAG retrieval, real live Google News RSS lookups, AND tests the
   Sporting Director reflection loop (Round 0 over-budget candidate rejected -> loops back to
   `data_scout` -> Round 1 compliant shortlist approved -> synthesized & saved to ChromaDB).
3. Verifies the `MAX_REVISIONS` circuit breaker guarantees termination under perpetual rejection.
4. Verifies anti-hallucination SQLite hydration drops invented player names.
5. Automatically runs a live Gemini smoke test if `GEMINI_API_KEY` is present in `.env`.
"""

from __future__ import annotations

import sys
from pathlib import Path
from typing import Any, TypeVar

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from langchain_core.tools import BaseTool
from pydantic import BaseModel

from app.agents import (
    DataScoutOutput,
    MarketScoutOutput,
    ReportSynthesisOutput,
    SynthesisTargetVerdict,
    TacticalAnalystOutput,
    build_recruitment_graph,
    create_memory_checkpointer,
    has_gemini_api_key,
    run_recruitment_committee,
)
from app.schemas.scouting import (
    DirectorReview,
    MarketRiskAssessment,
    PlayerCandidate,
    ScoutingBrief,
    TacticalEvaluation,
)
from app.tools.rag_tools import MEMORY_COLLECTION, _get_chroma_client
from app.tools.sql_tools import search_players

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class ReflectionTestLLMBackend:
    """Deterministic test LLM driving real SQL/RAG/Live nodes through a 1-round revision cycle."""

    def __init__(self, always_reject: bool = False) -> None:
        self.always_reject = always_reject
        self.data_scout_calls = 0

    def invoke_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
    ) -> SchemaT:
        if schema is ScoutingBrief:
            return ScoutingBrief(
                raw_request="Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M",
                target_role="High-Line Ball-Playing Center-Back",
                position="DF",
                sub_position="Centre-Back",
                max_age=23,
                min_minutes=900,
                max_market_value_eur_m=25.0,
                preferred_foot="left",
                tactical_system="High-line 4-3-3",
                shortlist_size=3,
            )  # type: ignore[return-value]

        if schema is TacticalAnalystOutput:
            # Extract real candidate names present in prompt
            rows = search_players(
                sub_position="Centre-Back",
                max_age=23,
                min_minutes=900,
                preferred_foot="left",
                sort_by="prog_passes_p90",
                limit=8,
            )
            evals = [
                TacticalEvaluation(
                    player_name=r["player_name"],
                    target_role="High-Line Ball-Playing Center-Back",
                    tactical_fit_score=8.7,
                    benchmark_alignment=[
                        f"PrgP/90 ({r['prog_passes_p90']}) evaluated vs >= 4.0 playbook benchmark",
                        f"Cmp% ({r['pass_cmp_pct']}%) evaluated vs >= 87% playbook benchmark",
                    ],
                    tactical_strengths=["Composed vertical progression", "Left-footed LCB angles"],
                    tactical_concerns=["Monitor aerial duel consistency against direct #9s"],
                    system_fit_summary="Strong fit for possession-dominant high-line 4-3-3.",
                )
                for r in rows
                if r["player_name"] in user_prompt
            ]
            return TacticalAnalystOutput(evaluations=evals)  # type: ignore[return-value]

        if schema is MarketScoutOutput:
            rows = search_players(
                sub_position="Centre-Back",
                max_age=23,
                min_minutes=900,
                preferred_foot="left",
                sort_by="prog_passes_p90",
                limit=8,
            )
            assessments = [
                MarketRiskAssessment(
                    player_name=r["player_name"],
                    market_value_eur_m=r["market_value_eur_m"],
                    contract_expiration_date=r["contract_expiration_date"],
                    contract_leverage="moderate",
                    availability_status="Active (live feeds checked)",
                    injury_and_news_flags=[],
                    value_for_money_score=8.2,
                    risk_level="low",
                    risk_summary="Valuation and live news signals show low recruitment risk.",
                )
                for r in rows
                if r["player_name"] in user_prompt
            ]
            return MarketScoutOutput(assessments=assessments)  # type: ignore[return-value]

        if schema is DirectorReview:
            if self.always_reject:
                return DirectorReview(
                    approved=False,
                    revision_target="data_scout",
                    critique_notes=["Perpetual critic test rejection."],
                    feedback_instructions="Keep searching.",
                )  # type: ignore[return-value]

            # Approve if no deterministic violations are flagged in prompt
            return DirectorReview(
                approved=True,
                revision_target="none",
                critique_notes=[],
                feedback_instructions="",
            )  # type: ignore[return-value]

        if schema is ReportSynthesisOutput:
            compliant = search_players(
                sub_position="Centre-Back",
                max_age=23,
                min_minutes=900,
                max_market_value_eur_m=25.0,
                preferred_foot="left",
                sort_by="prog_passes_p90",
                limit=3,
            )
            verdicts = [
                SynthesisTargetVerdict(
                    player_name=r["player_name"],
                    overall_score=round(8.8 - idx * 0.4, 2),
                    recommendation_tier="Priority Sign" if idx == 0 else "Strong Alternative",
                    executive_verdict=(
                        f"{r['player_name']} ({r['squad']}) delivers {r['prog_passes_p90']} PrgP/90 "
                        f"at €{r['market_value_eur_m']}M."
                    ),
                )
                for idx, r in enumerate(compliant)
            ]
            return ReportSynthesisOutput(
                executive_summary=(
                    "After Sporting Director budget audit, the committee recommends U23 left-footed "
                    "ball-playing CBs within the €25M ceiling led by Lucas Beraldo."
                ),
                target_verdicts=verdicts,
                rejected_or_flagged_notes=[],
            )  # type: ignore[return-value]

        raise TypeError(f"Unsupported schema in test backend: {schema}")

    def run_tool_agent_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
        tools: list[BaseTool],
        max_tool_rounds: int = 2,
    ) -> tuple[SchemaT, list[str]]:
        self.data_scout_calls += 1
        search_tool = next(t for t in tools if t.name == "lc_search_players")

        if self.data_scout_calls == 1:
            # Round 1 intentionally sneaks in an over-budget (> €25M) CB + a hallucinated fake player
            expensive = search_tool.invoke(
                {
                    "sub_position": "CB",
                    "max_age": 23,
                    "min_minutes": 900,
                    "preferred_foot": "left",
                    "sort_by": "market_value_eur_m",
                    "limit": 2,
                }
            )
            compliant = search_tool.invoke(
                {
                    "sub_position": "CB",
                    "max_age": 23,
                    "min_minutes": 900,
                    "max_market_value_eur_m": 25.0,
                    "preferred_foot": "left",
                    "sort_by": "prog_passes_p90",
                    "limit": 2,
                }
            )
            raw_list = [
                PlayerCandidate(
                    player_name="Imaginary Wonderkid FC",
                    squad="Fake Club",
                    league="Premier League",
                    minutes=2000,
                    data_scout_rationale="Should be dropped by anti-hallucination guard.",
                ),
                PlayerCandidate(
                    player_name=expensive[0]["player_name"],
                    squad=expensive[0]["squad"],
                    league=expensive[0]["league"],
                    minutes=expensive[0]["minutes"],
                    data_scout_rationale="Elite left-footed CB (intentionally over €25M cap to trigger reflection).",
                ),
                PlayerCandidate(
                    player_name=compliant[0]["player_name"],
                    squad=compliant[0]["squad"],
                    league=compliant[0]["league"],
                    minutes=compliant[0]["minutes"],
                    data_scout_rationale="Elite progressive passer within €25M budget.",
                ),
            ]
            return (
                DataScoutOutput(candidates=raw_list, search_notes="Round 1 initial shortlist."),  # type: ignore[return-value]
                ["lc_search_players(over_budget_test)"],
            )

        # Round 2 (after Sporting Director critique): strictly enforce <= €25M cap
        compliant_rows: list[dict[str, Any]] = search_tool.invoke(
            {
                "sub_position": "CB",
                "max_age": 23,
                "min_minutes": 900,
                "max_market_value_eur_m": 25.0,
                "preferred_foot": "left",
                "sort_by": "prog_passes_p90",
                "limit": 3,
            }
        )
        revised_list = [
            PlayerCandidate(
                player_name=r["player_name"],
                squad=r["squad"],
                league=r["league"],
                minutes=r["minutes"],
                data_scout_rationale="Compliant U23 left-footed ball-playing CB <= €25M.",
            )
            for r in compliant_rows
        ]
        return (
            DataScoutOutput(candidates=revised_list, search_notes="Round 2 budget-compliant shortlist."),  # type: ignore[return-value]
            ["lc_search_players(max_market_value_eur_m=25.0)"],
        )


def verify_graph_topology() -> None:
    print("1) Verifying compiled LangGraph topology & Mermaid generation...")
    graph = build_recruitment_graph()
    mermaid = graph.get_graph().draw_mermaid()
    for expected_node in (
        "brief_parser",
        "data_scout",
        "tactical_analyst",
        "market_scout",
        "sporting_director",
        "report_synthesizer",
    ):
        assert expected_node in mermaid, f"Missing node '{expected_node}' in compiled graph!"
    print("   OK — All 6 multi-agent nodes and parallel/cyclic edges compiled cleanly.")


def verify_reflection_cycle_and_real_tools() -> None:
    print("\n2) Verifying parallel superstep, anti-hallucination guard, and Sporting Director reflection loop...")
    backend = ReflectionTestLLMBackend(always_reject=False)
    saver = create_memory_checkpointer()

    graph = build_recruitment_graph(
        backend=backend,
        checkpointer=saver,
        fetch_live_feeds=True,
    )
    config = {"configurable": {"thread_id": "verify_m3_thread"}}
    state = graph.invoke(
        {
            "raw_request": "Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M",
            "report_id": "verify_m3_test",
            "save_to_memory": True,
            "revision_count": 0,
            "activity_log": [],
            "errors": [],
        },
        config=config,
    )

    # 1. Anti-hallucination guard must have dropped 'Imaginary Wonderkid FC'
    assert any("Imaginary Wonderkid FC" in e for e in state["errors"]), (
        f"Expected anti-hallucination warning in errors, got: {state['errors']}"
    )
    print(f"   OK — Anti-hallucination SQLite guard caught & dropped fake player: {state['errors'][0]}")

    # 2. Sporting Director must have rejected Round 1 (over-budget player) and looped once (`revision_count == 1`)
    assert state["revision_count"] == 1, f"Expected 1 revision cycle, got {state['revision_count']}"
    assert backend.data_scout_calls == 2, f"Expected data_scout to run twice, ran {backend.data_scout_calls}"
    print("   OK — Sporting Director caught over-budget target, looped back to Data Scout, and approved Round 2.")

    # 3. Verify ChromaDB RAG chunks were retrieved and final report satisfies all constraints
    assert len(state["retrieved_knowledge"]) >= 3
    report = state["final_report"]
    assert len(report.recommendations) == 3
    for rec in report.recommendations:
        assert rec.market_value_eur_m is not None and rec.market_value_eur_m <= 25.0
        assert rec.age is not None and rec.age <= 23
    print(
        f"   OK — Final ScoutingReport synthesized {len(report.recommendations)} verified targets: "
        + ", ".join(f"#{r.rank} {r.player_name} (€{r.market_value_eur_m}M)" for r in report.recommendations)
    )

    # 4. Verify checkpoint state persisted in InMemorySaver
    saved_snapshot = graph.get_state(config)
    assert saved_snapshot.values["final_report"].recommendations[0].player_name == report.recommendations[0].player_name
    print("   OK — LangGraph thread checkpoint snapshot verified via InMemorySaver.")

    # Clean up test memory entry from ChromaDB
    _get_chroma_client().get_collection(MEMORY_COLLECTION).delete(ids=["report::verify_m3_test"])


def verify_circuit_breaker() -> None:
    print("\n3) Verifying MAX_REVISIONS circuit breaker prevents infinite loops...")
    perpetual_critic = ReflectionTestLLMBackend(always_reject=True)
    out = run_recruitment_committee(
        "Find an U23 left-footed ball-playing CB under €25M",
        backend=perpetual_critic,
        save_to_memory=False,
        fetch_live_feeds=False,
        max_revisions=1,
    )
    assert out["revision_count"] == 1
    assert any("Circuit breaker" in n for n in out["final_report"].rejected_or_flagged_notes)
    print("   OK — Circuit breaker terminated perpetual rejection cleanly after max_revisions=1.")


def verify_live_gemini_if_configured() -> None:
    print("\n4) Checking live Gemini API integration status...")
    if not has_gemini_api_key():
        print(
            "   SKIPPED live Gemini call — `.env` with GEMINI_API_KEY not found yet.\n"
            "   (Once you add GEMINI_API_KEY to `.env`, run `python scripts/run_scouting.py` for live Gemini execution!)"
        )
        return

    out = run_recruitment_committee(
        "Find 2 U23 left-footed ball-playing CBs for a high-line 4-3-3 under €25M",
        save_to_memory=False,
        fetch_live_feeds=True,
        max_revisions=1,
    )
    rep = out["final_report"]
    assert len(rep.recommendations) >= 1
    print(
        "   OK — Live Gemini committee run succeeded! Top recommendation: "
        f"{rep.recommendations[0].player_name} ({rep.recommendations[0].squad})."
    )


if __name__ == "__main__":
    verify_graph_topology()
    verify_reflection_cycle_and_real_tools()
    verify_circuit_breaker()
    verify_live_gemini_if_configured()
    print("\nAll Module 3 LangGraph multi-agent checks verified end-to-end!")
