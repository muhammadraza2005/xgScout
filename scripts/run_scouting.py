"""CLI runner for xgScout's Multi-Agent LangGraph Recruitment Committee.

Examples:
    python scripts/run_scouting.py "Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M"
    python scripts/run_scouting.py --mermaid
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.agents import (
    CommitteeState,
    MissingGeminiAPIKeyError,
    build_recruitment_graph,
    create_memory_checkpointer,
    has_gemini_api_key,
)
from app.schemas.scouting import ScoutingReport


def print_report(report: ScoutingReport) -> None:
    print("\n" + "=" * 78)
    print(f"xgScout RECRUITMENT COMMITTEE DOSSIER — {report.brief.target_role.upper()}")
    print("=" * 78)
    print(f"Request        : {report.brief.raw_request}")
    print(f"Revisions Used : {report.revision_count}")
    print(f"\nEXECUTIVE SUMMARY:\n{report.executive_summary}\n")

    for rec in report.recommendations:
        mv = f"€{rec.market_value_eur_m}M" if rec.market_value_eur_m is not None else "N/A"
        print("-" * 78)
        print(
            f"#{rec.rank} {rec.player_name} ({rec.squad}, {rec.league}) | "
            f"Age: {rec.age} | Value: {mv} | Score: {rec.overall_score}/10 [{rec.recommendation_tier}]"
        )
        print(f"  Verdict        : {rec.executive_verdict}")
        print(
            f"  Tactical Fit   : {rec.tactical_evaluation.tactical_fit_score}/10 — "
            f"{rec.tactical_evaluation.system_fit_summary}"
        )
        print(
            f"  Market & Risk  : {rec.market_risk.value_for_money_score}/10 "
            f"(risk={rec.market_risk.risk_level}, contract={rec.market_risk.contract_expiration_date or 'N/A'}) — "
            f"{rec.market_risk.risk_summary}"
        )

    if report.rejected_or_flagged_notes:
        print("\nCOMMITTEE CAVEATS & NOTES:")
        for note in report.rejected_or_flagged_notes:
            print(f"  * {note}")
    print("=" * 78)


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run the xgScout Multi-Agent LangGraph Recruitment Committee."
    )
    parser.add_argument(
        "brief",
        nargs="?",
        default="Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M",
        help="Natural-language scouting brief.",
    )
    parser.add_argument(
        "--mermaid",
        action="store_true",
        help="Print the compiled LangGraph Mermaid diagram and exit.",
    )
    parser.add_argument(
        "--no-memory",
        action="store_true",
        help="Do not persist the final report into ChromaDB episodic memory.",
    )
    args = parser.parse_args()

    checkpointer = create_memory_checkpointer()
    graph = build_recruitment_graph(checkpointer=checkpointer)

    if args.mermaid:
        print(graph.get_graph().draw_mermaid())
        return 0

    if not has_gemini_api_key():
        print(
            "ERROR: GEMINI_API_KEY is not configured yet.\n"
            "1. Copy `.env.example` to `.env`\n"
            "2. Paste your free Google AI Studio key (https://aistudio.google.com/apikey)\n"
            "3. Re-run `python scripts/run_scouting.py \"...\"`",
            file=sys.stderr,
        )
        return 1

    print(f"Launching xgScout Recruitment Committee for:\n  \"{args.brief}\"\n")

    initial_state: CommitteeState = {
        "raw_request": args.brief,
        "save_to_memory": not args.no_memory,
        "revision_count": 0,
        "activity_log": [],
        "errors": [],
    }
    config = {"configurable": {"thread_id": "cli_session_1"}}

    final_report: ScoutingReport | None = None
    try:
        for step_update in graph.stream(initial_state, config=config, stream_mode="updates"):
            for node_name, delta in step_update.items():
                for entry in delta.get("activity_log") or []:
                    print(f"  -> {entry}")
                for err in delta.get("errors") or []:
                    print(f"  [!] {err}")
                if "final_report" in delta:
                    final_report = delta["final_report"]
    except MissingGeminiAPIKeyError as exc:
        print(f"ERROR: {exc}", file=sys.stderr)
        return 1

    if final_report is not None:
        print_report(final_report)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
