"""End-to-end verification suite for Module 2:
1. Typed Pydantic v2 scouting schemas
2. Deterministic SQLite scouting tools + SQL injection guard + fuzzy typo recovery
3. ChromaDB local ONNX vector indexing, semantic RAG retrieval, and episodic memory
4. Live FPL availability (with TTL cache speed check) + Google News RSS / ddgs search
5. MCP Server (`mcp` v2 SDK) tool registration, JSON schemas, and live tool invocation
"""

from __future__ import annotations

import asyncio
import inspect
import sys
import time
from pathlib import Path

# Ensure repo root is importable when executed as `python scripts/verify_module2.py`
ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from app.schemas.scouting import (
    DirectorReview,
    MarketRiskAssessment,
    PlayerCandidate,
    RecommendedTarget,
    ScoutingBrief,
    ScoutingReport,
    TacticalEvaluation,
)
from app.tools.live_tools import check_fpl_availability, search_player_news
from app.tools.mcp_server import mcp
from app.tools.rag_tools import (
    MEMORY_COLLECTION,
    _get_chroma_client,
    index_knowledge_base,
    save_scouting_report_to_memory,
    search_tactical_knowledge,
)
from app.tools.sql_tools import (
    compare_players,
    get_player_profile,
    list_leagues_and_positions,
    search_players,
)


def verify_schemas() -> None:
    print("1) Verifying Pydantic v2 scouting schemas...")
    brief = ScoutingBrief(
        raw_request="Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M",
        target_role="High-Line Ball-Playing Center-Back",
        sub_position="Centre-Back",
        max_age=23,
        min_minutes=900,
        max_market_value_eur_m=25.0,
        preferred_foot="left",
        shortlist_size=3,
    )
    cand = PlayerCandidate(
        player_name="Lucas Beraldo",
        squad="Paris S-G",
        league="Ligue 1",
        age=20,
        sub_position="Centre-Back",
        foot="left",
        minutes=1750,
        market_value_eur_m=22.0,
        key_metrics={"prog_passes_p90": 5.87, "pass_cmp_pct": 94.4},
        data_scout_rationale="Elite progressive passer among U23 left-footed CBs.",
    )
    tac = TacticalEvaluation(
        player_name="Lucas Beraldo",
        target_role=brief.target_role,
        tactical_fit_score=8.9,
        benchmark_alignment=["PrgP/90 5.87 >= 4.0 benchmark", "Cmp% 94.4% >= 87% benchmark"],
        tactical_strengths=["Line-breaking left foot", "Composure under high press"],
        tactical_concerns=["Aerial physicality against target men"],
        system_fit_summary="Natural LCB fit for a high-possession 4-3-3.",
    )
    risk = MarketRiskAssessment(
        player_name="Lucas Beraldo",
        market_value_eur_m=22.0,
        contract_expiration_date="2028-06-30",
        contract_leverage="locked_long_term",
        availability_status="Active",
        value_for_money_score=8.0,
        risk_level="low",
        risk_summary="Within €25M market valuation, though long PSG contract limits discount leverage.",
    )
    review = DirectorReview(approved=True)
    assert review.approved is True

    report = ScoutingReport(
        brief=brief,
        executive_summary="Lucas Beraldo tops the U23 left-footed ball-playing CB shortlist.",
        recommendations=[
            RecommendedTarget(
                rank=1,
                player_name="Lucas Beraldo",
                squad="Paris S-G",
                league="Ligue 1",
                age=20,
                market_value_eur_m=22.0,
                overall_score=8.7,
                recommendation_tier="Priority Sign",
                candidate_data=cand,
                tactical_evaluation=tac,
                market_risk=risk,
                executive_verdict="Top priority LCB target.",
            )
        ],
    )
    assert len(report.recommendations) == 1
    print("   OK — All Pydantic v2 contracts validated cleanly.")


def verify_sql_tools() -> None:
    print("\n2) Verifying SQLite scouting tools...")
    meta = list_leagues_and_positions()
    assert meta["total_players"] > 2000
    assert "Premier League" in meta["leagues"]
    print(f"   OK — Metadata loaded ({meta['total_players']:,} players across {len(meta['leagues'])} leagues).")

    cbs = search_players(
        sub_position="CB",  # tests alias -> 'Centre-Back'
        max_age=23,
        min_minutes=900,
        max_market_value_eur_m=25.0,
        preferred_foot="left",
        sort_by="progressive_passes",  # tests sort alias -> 'prog_passes_p90'
        limit=5,
    )
    assert len(cbs) > 0, "Expected U23 left-footed CB results <= €25M"
    print(f"   OK — Found {len(cbs)} U23 left-footed CBs <= €25M. Top hit: {cbs[0]['player_name']} ({cbs[0]['prog_passes_p90']} PrgP/90).")

    # Accent-insensitive lookup & entity-resolution check
    paz = get_player_profile("Nicolas Paz")
    assert paz["found"] is True
    assert paz["player"]["squad"] == "Como"
    assert paz["player"]["sub_position"] != "Centre-Back"
    frances = get_player_profile("Alejandro Frances")
    assert frances["found"] is True
    assert frances["player"]["sub_position"] == "Centre-Back"
    print(
        f"   OK — Accent-insensitive lookups: {paz['player']['player_name']} ({paz['player']['squad']}) & "
        f"{frances['player']['player_name']} ({frances['player']['sub_position']})."
    )

    # Typo fuzzy suggestion check
    typo = get_player_profile("Lamine Yamalll")
    assert typo["found"] is False
    assert any("Lamine Yamal" in s for s in typo["suggestions"]), f"Unexpected suggestions: {typo}"
    print(f"   OK — Fuzzy typo recovery suggested: {typo['suggestions'][:2]}.")

    # Head-to-head comparison check
    comp = compare_players(["Lucas Beraldo", "El Chadaille Bitshiabu"])
    assert len(comp["players_compared"]) == 2
    assert "prog_passes_p90" in comp["metric_leaders"]
    print(
        f"   OK — Player comparison computed; PrgP/90 leader: "
        f"{comp['metric_leaders']['prog_passes_p90']['leader']} ({comp['metric_leaders']['prog_passes_p90']['value']})."
    )

    # SQL injection allowlist guard check
    try:
        search_players(sort_by="minutes; DROP TABLE players;--")
        raise AssertionError("Expected ValueError on malicious sort_by!")
    except ValueError:
        print("   OK — SQL injection allowlist guard blocked invalid sort_by column.")


def verify_rag_tools() -> None:
    print("\n3) Verifying ChromaDB Vector RAG & episodic memory...")
    idx_info = index_knowledge_base(reset=True)
    assert idx_info["chunks_upserted"] >= 16, f"Expected >= 16 section chunks across playbooks, got {idx_info}"
    # Run second time without reset to verify idempotency
    idx_again = index_knowledge_base(reset=False)
    assert idx_again["total_chunks_in_collection"] == idx_info["chunks_upserted"]
    print(f"   OK — Indexed {len(idx_info['files_indexed'])} playbooks into {idx_info['total_chunks_in_collection']} idempotent ChromaDB chunks.")

    hits = search_tactical_knowledge(
        "progressive passing and aerial win percentage benchmarks for a high-line ball-playing center back",
        top_k=3,
        include_past_reports=False,
    )
    assert hits and hits[0]["source"] == "high_line_cb.md", f"Unexpected top RAG hit: {hits}"
    print(
        f"   OK — Top RAG chunk: {hits[0]['source']} [{hits[0]['section']}] "
        f"(cosine similarity: {hits[0]['similarity_score']})."
    )

    # Test saving & retrieving episodic scouting memory, then clean up synthetic test doc
    save_res = save_scouting_report_to_memory(
        report_id="verify_test_001",
        target_role="Press-Resistant Defensive Midfielder",
        summary_text="Evaluated U24 Ligue 1 pivots with >= 5.5 PrgP/90 and strong press resistance.",
        recommended_players=[" Joao Neves ", "Carlos Baleba"],
        max_budget_eur_m=45.0,
    )
    assert save_res["saved"] is True

    mem_hits = search_tactical_knowledge(
        "past committee report on U24 Ligue 1 defensive midfielder pivots",
        top_k=4,
        include_past_reports=True,
    )
    assert any(h["doc_type"] == "past_report" for h in mem_hits), "Expected saved past report in RAG results"
    print("   OK — Saved & retrieved past scouting report from ChromaDB episodic memory.")

    # Clean up test memory entry so data/chroma holds only clean data
    client = _get_chroma_client()
    client.get_collection(MEMORY_COLLECTION).delete(ids=["report::verify_test_001"])


def verify_live_tools() -> None:
    print("\n4) Verifying live FPL availability (with TTL cache) & player news...")
    t0 = time.perf_counter()
    saliba = check_fpl_availability("William Saliba", force_refresh=True)
    t_network = (time.perf_counter() - t0) * 1000

    t1 = time.perf_counter()
    saliba_cached = check_fpl_availability("Saliba", force_refresh=False)
    t_cached = (time.perf_counter() - t1) * 1000

    assert saliba["found"] is True
    assert saliba_cached["found"] is True
    print(
        f"   OK — FPL live check: {saliba['player_name']} ({saliba['team']}) -> {saliba['status_label']} "
        f"[network: {t_network:.0f}ms, cached: {t_cached:.1f}ms]."
    )

    non_epl = check_fpl_availability("Lucas Beraldo")
    assert non_epl["found"] is False and non_epl["note"]
    print("   OK — Non-EPL player gracefully flagged to fall back to live news search.")

    news = search_player_news("Lucas Beraldo", topic="PSG OR transfer", max_results=3)
    assert len(news) >= 1, "Expected at least 1 live news article"
    print(f"   OK — Live news returned {len(news)} articles via '{news[0]['provider']}' (top: {news[0]['title'][:75]}...).")


async def verify_mcp_server() -> None:
    print("\n5) Verifying MCP Server (mcp v2 SDK)...")
    tools_res = mcp.list_tools()
    tools = await tools_res if inspect.iscoroutine(tools_res) else tools_res
    tool_names = [t.name for t in tools]
    assert len(tool_names) >= 9, f"Expected >= 9 registered MCP tools, got {len(tool_names)}: {tool_names}"
    print(f"   OK — MCPServer registered {len(tool_names)} tools: {', '.join(tool_names)}")

    call_res = mcp.call_tool(
        "xgscout_search_players",
        {
            "sub_position": "Inside Forward",
            "max_age": 22,
            "min_minutes": 900,
            "sort_by": "npxg_p90",
            "limit": 3,
        },
    )
    result = await call_res if inspect.iscoroutine(call_res) else call_res
    assert not getattr(result, "isError", False), f"MCP call_tool returned error: {result}"
    print(f"   OK — Invoked 'xgscout_search_players' through MCP protocol layer successfully.")


if __name__ == "__main__":
    verify_schemas()
    verify_sql_tools()
    verify_rag_tools()
    verify_live_tools()
    asyncio.run(verify_mcp_server())
    print("\nAll Module 2 components verified end-to-end!")
