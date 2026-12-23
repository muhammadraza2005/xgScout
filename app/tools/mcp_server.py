"""Model Context Protocol (MCP) Server exposing xgScout's football intelligence tools.

Built on the official `mcp` v2 Python SDK (`MCPServer`).
Can be run standalone over stdio (`python -m app.tools.mcp_server`) for external MCP hosts
(Claude Desktop, Cursor, Antigravity) or invoked in-process / via client sessions.
"""

from __future__ import annotations

from typing import Any

from mcp.server.mcpserver import MCPServer

from app.tools.live_tools import check_fpl_availability, search_player_news
from app.tools.rag_tools import (
    index_knowledge_base,
    save_scouting_report_to_memory,
    search_tactical_knowledge,
)
from app.tools.sql_tools import (
    compare_players,
    get_player_profile,
    get_squad_tactical_profile,
    list_leagues_and_positions,
    list_squads,
    search_players,
)

mcp = MCPServer(
    name="xgScout",
    title="xgScout Football Scouting & Tactical Intelligence MCP Server",
    description=(
        "Exposes quantitative Top-5-League SQLite stats, Transfermarkt valuations, "
        "ChromaDB tactical RAG playbooks, official FPL availability, and live football news."
    ),
    instructions=(
        "Use SQL tools (`xgscout_search_players`, `xgscout_get_player_profile`, "
        "`xgscout_compare_players`) for exact numerical player filtering and comparisons. "
        "Use `xgscout_search_tactical_knowledge` for tactical role benchmarks and red flags. "
        "Use `xgscout_check_fpl_availability` and `xgscout_search_player_news` for live "
        "injuries, availability, and transfer news."
    ),
    version="0.2.0",
)


# ---------------------------------------------------------------------------
# 1. Quantitative SQLite Scouting Tools
# ---------------------------------------------------------------------------


@mcp.tool(
    name="xgscout_list_db_metadata",
    description="List available Top-5 leagues, position codes, sub-positions, and sortable metrics in scouting.db.",
)
def mcp_list_db_metadata() -> dict[str, Any]:
    return list_leagues_and_positions()


@mcp.tool(
    name="xgscout_search_players",
    description=(
        "Search and rank Top-5 European League players in SQLite using exact numerical filters "
        "(position/sub_position, max_age, min_minutes, max_market_value_eur_m, league, preferred_foot, "
        "and per-90 thresholds)."
    ),
)
def mcp_search_players(
    position: str | None = None,
    sub_position: str | None = None,
    max_age: int | None = None,
    min_age: int | None = None,
    min_minutes: int = 900,
    max_market_value_eur_m: float | None = None,
    league: str | None = None,
    preferred_foot: str | None = None,
    min_prog_passes_p90: float | None = None,
    min_prog_carries_p90: float | None = None,
    min_pass_cmp_pct: float | None = None,
    min_tkl_int_p90: float | None = None,
    min_aerial_won_pct: float | None = None,
    min_npxg_p90: float | None = None,
    min_xag_p90: float | None = None,
    sort_by: str = "prog_passes_p90",
    sort_ascending: bool = False,
    limit: int = 10,
) -> list[dict[str, Any]]:
    return search_players(
        position=position,
        sub_position=sub_position,
        max_age=max_age,
        min_age=min_age,
        min_minutes=min_minutes,
        max_market_value_eur_m=max_market_value_eur_m,
        league=league,
        preferred_foot=preferred_foot,
        min_prog_passes_p90=min_prog_passes_p90,
        min_prog_carries_p90=min_prog_carries_p90,
        min_pass_cmp_pct=min_pass_cmp_pct,
        min_tkl_int_p90=min_tkl_int_p90,
        min_aerial_won_pct=min_aerial_won_pct,
        min_npxg_p90=min_npxg_p90,
        min_xag_p90=min_xag_p90,
        sort_by=sort_by,
        sort_ascending=sort_ascending,
        limit=limit,
    )


@mcp.tool(
    name="xgscout_get_player_profile",
    description="Fetch full FBref per-90 stats and Transfermarkt contract/valuation details for a named player.",
)
def mcp_get_player_profile(
    player_name: str,
    squad: str | None = None,
) -> dict[str, Any]:
    return get_player_profile(player_name=player_name, squad=squad)


@mcp.tool(
    name="xgscout_compare_players",
    description="Compare 2 to 6 players side-by-side across key scouting metrics and identify metric leaders.",
)
def mcp_compare_players(
    player_names: list[str],
    metrics: list[str] | None = None,
) -> dict[str, Any]:
    return compare_players(player_names=player_names, metrics=metrics)


@mcp.tool(
    name="xgscout_list_squads",
    description="List all 96 Top-5 European League clubs in scouting.db with squad size, goals, and total market value.",
)
def mcp_list_squads(league: str | None = None) -> list[dict[str, Any]]:
    return list_squads(league=league)


@mcp.tool(
    name="xgscout_get_squad_tactical_profile",
    description=(
        "Compute an opposition club's matchday statistical profile, tactical style tags, "
        "top goal threats, progression hubs, and exploitable defensive triggers."
    ),
)
def mcp_get_squad_tactical_profile(squad_name: str) -> dict[str, Any]:
    return get_squad_tactical_profile(squad_name=squad_name)


# ---------------------------------------------------------------------------
# 2. ChromaDB Tactical RAG & Memory Tools
# ---------------------------------------------------------------------------


@mcp.tool(
    name="xgscout_index_knowledge_base",
    description="Index or refresh Markdown tactical role playbooks from `knowledge_base/` into ChromaDB.",
)
def mcp_index_knowledge_base(reset: bool = False) -> dict[str, Any]:
    return index_knowledge_base(reset=reset)


@mcp.tool(
    name="xgscout_search_tactical_knowledge",
    description=(
        "Semantic RAG search over tactical role playbooks (benchmarks, strengths, red flags) "
        "and saved past committee scouting reports."
    ),
)
def mcp_search_tactical_knowledge(
    query: str,
    top_k: int = 4,
    include_past_reports: bool = True,
) -> list[dict[str, Any]]:
    return search_tactical_knowledge(
        query=query,
        top_k=top_k,
        include_past_reports=include_past_reports,
    )


@mcp.tool(
    name="xgscout_save_report_to_memory",
    description="Save a finalized scouting committee report into ChromaDB long-term institutional memory.",
)
def mcp_save_report_to_memory(
    report_id: str,
    target_role: str,
    summary_text: str,
    recommended_players: list[str],
    max_budget_eur_m: float | None = None,
) -> dict[str, Any]:
    return save_scouting_report_to_memory(
        report_id=report_id,
        target_role=target_role,
        summary_text=summary_text,
        recommended_players=recommended_players,
        max_budget_eur_m=max_budget_eur_m,
    )


# ---------------------------------------------------------------------------
# 3. Live Zero-Paywall Context Tools (FPL + News)
# ---------------------------------------------------------------------------


@mcp.tool(
    name="xgscout_check_fpl_availability",
    description="Check live English Premier League injury, suspension, and availability flags via official FPL API.",
)
def mcp_check_fpl_availability(player_name: str) -> dict[str, Any]:
    return check_fpl_availability(player_name=player_name)


@mcp.tool(
    name="xgscout_search_player_news",
    description="Search live transfer, contract, and injury news articles via Google News RSS (with ddgs fallback).",
)
def mcp_search_player_news(
    player_name: str,
    topic: str = "transfer OR injury",
    max_results: int = 5,
) -> list[dict[str, Any]]:
    return search_player_news(
        player_name=player_name,
        topic=topic,
        max_results=max_results,
    )


if __name__ == "__main__":
    mcp.run()
