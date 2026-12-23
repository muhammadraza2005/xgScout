"""LangChain `@tool` bindings wrapping Module 2 SQLite, ChromaDB RAG, and Live tools.

Scoping tools per specialist agent follows the Principle of Least Privilege:
- Data Scout only receives quantitative SQLite tools.
- Tactical Fit Analyst only receives ChromaDB tactical RAG search.
- Market & Risk Scout only receives live FPL availability and news search tools.
"""

from __future__ import annotations

from typing import Any

from langchain_core.tools import BaseTool, tool

from app.tools.live_tools import check_fpl_availability, search_player_news
from app.tools.rag_tools import search_tactical_knowledge
from app.tools.sql_tools import (
    compare_players,
    get_player_profile,
    list_leagues_and_positions,
    search_players,
)


# ---------------------------------------------------------------------------
# Quantitative SQLite Tools (for Data Scout Agent)
# ---------------------------------------------------------------------------


@tool
def lc_list_db_metadata() -> dict[str, Any]:
    """List valid Top-5 leagues, position codes, sub-positions, and sortable metric names in scouting.db."""
    return list_leagues_and_positions()


@tool
def lc_search_players(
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
    limit: int = 8,
) -> list[dict[str, Any]]:
    """Search and rank Top-5 European League players in SQLite with exact numerical filters."""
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


@tool
def lc_get_player_profile(player_name: str, squad: str | None = None) -> dict[str, Any]:
    """Fetch full per-90 stats and Transfermarkt contract/valuation profile for a specific player."""
    return get_player_profile(player_name=player_name, squad=squad)


@tool
def lc_compare_players(
    player_names: list[str],
    metrics: list[str] | None = None,
) -> dict[str, Any]:
    """Compare 2 to 6 players side-by-side across key per-90 and market metrics."""
    return compare_players(player_names=player_names, metrics=metrics)


# ---------------------------------------------------------------------------
# ChromaDB RAG Tool (for Tactical Fit Analyst Agent)
# ---------------------------------------------------------------------------


@tool
def lc_search_tactical_knowledge(
    query: str,
    top_k: int = 4,
    include_past_reports: bool = True,
) -> list[dict[str, Any]]:
    """Retrieve tactical role playbooks (statistical benchmarks, strengths, red flags) and past reports."""
    return search_tactical_knowledge(
        query=query,
        top_k=top_k,
        include_past_reports=include_past_reports,
    )


# ---------------------------------------------------------------------------
# Live Zero-Paywall Tools (for Market & Risk Scout Agent)
# ---------------------------------------------------------------------------


@tool
def lc_check_fpl_availability(player_name: str) -> dict[str, Any]:
    """Check official live English Premier League injury, suspension, and availability flags."""
    return check_fpl_availability(player_name=player_name)


@tool
def lc_search_player_news(
    player_name: str,
    topic: str = "transfer OR injury",
    max_results: int = 4,
) -> list[dict[str, Any]]:
    """Search live Google News RSS (with ddgs fallback) for transfer, contract, or injury headlines."""
    return search_player_news(
        player_name=player_name,
        topic=topic,
        max_results=max_results,
    )


DATA_SCOUT_TOOLS: list[BaseTool] = [
    lc_list_db_metadata,
    lc_search_players,
    lc_get_player_profile,
    lc_compare_players,
]

TACTICAL_ANALYST_TOOLS: list[BaseTool] = [
    lc_search_tactical_knowledge,
]

MARKET_SCOUT_TOOLS: list[BaseTool] = [
    lc_check_fpl_availability,
    lc_search_player_news,
]

ALL_LANGCHAIN_TOOLS: list[BaseTool] = (
    DATA_SCOUT_TOOLS + TACTICAL_ANALYST_TOOLS + MARKET_SCOUT_TOOLS
)
