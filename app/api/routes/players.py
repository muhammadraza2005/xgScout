"""REST endpoints for deterministic SQLite player discovery, profiles, and comparisons."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import APIRouter, HTTPException, Query

from app.schemas.api import PlayerCompareRequest
from app.tools.live_tools import check_fpl_availability, search_player_news
from app.tools.sql_tools import (
    compare_players,
    get_player_profile,
    list_leagues_and_positions,
    search_players,
)

router = APIRouter(prefix="/players", tags=["Players & Quantitative Stats"])


@router.get("/metadata")
async def api_list_players_metadata() -> dict[str, Any]:
    """List Top-5 leagues, position groups, sub-positions, and valid sortable metrics."""
    return await asyncio.to_thread(list_leagues_and_positions)


@router.get("/search")
async def api_search_players(
    position: str | None = None,
    sub_position: str | None = None,
    max_age: int | None = Query(default=None, ge=15, le=45),
    min_age: int | None = Query(default=None, ge=15, le=45),
    min_minutes: int = Query(default=900, ge=0),
    max_market_value_eur_m: float | None = Query(default=None, ge=0.0),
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
    limit: int = Query(default=10, ge=1, le=25),
) -> dict[str, Any]:
    """Filter and rank Top-5 European League players deterministically from SQLite."""
    players = await asyncio.to_thread(
        search_players,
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
    return {"count": len(players), "players": players}


@router.post("/compare")
async def api_compare_players(payload: PlayerCompareRequest) -> dict[str, Any]:
    """Compare 2 to 6 players head-to-head across per-90, percentage, and market metrics."""
    return await asyncio.to_thread(
        compare_players,
        player_names=payload.player_names,
        metrics=payload.metrics,
    )


@router.get("/{player_name}")
async def api_get_player_profile(
    player_name: str,
    squad: str | None = None,
    include_live: bool = False,
) -> dict[str, Any]:
    """Fetch a player's full statistical/contract profile, with optional live FPL & news checks."""
    result = await asyncio.to_thread(
        get_player_profile,
        player_name=player_name,
        squad=squad,
    )
    if not result.get("found"):
        raise HTTPException(
            status_code=404,
            detail={
                "message": f"Player '{player_name}' not found in scouting.db.",
                "suggestions": result.get("suggestions", []),
            },
        )

    if include_live:
        canonical = result["player"]["player_name"]
        fpl, news = await asyncio.gather(
            asyncio.to_thread(check_fpl_availability, canonical),
            asyncio.to_thread(search_player_news, canonical, "transfer OR injury", 3),
        )
        result["fpl_availability"] = fpl
        result["recent_news"] = news

    return result
