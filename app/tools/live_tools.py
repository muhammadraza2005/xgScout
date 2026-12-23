"""Live zero-paywall football intelligence tools (FPL official API + Google News RSS / ddgs).

Resilience patterns:
- In-memory TTL cache (15 minutes) for FPL `bootstrap-static` so multi-candidate checks
  reuse a single HTTP download instead of hammering the public endpoint.
- Primary/secondary provider failover for live player news: Google News RSS (fast, structured
  XML) primary -> `ddgs` (`yahoo` backend) automatic fallback.
"""

from __future__ import annotations

import time
import urllib.parse
import xml.etree.ElementTree as ET
from typing import Any

import httpx
from ddgs import DDGS

from app.schemas.scouting import FPLAvailability, NewsArticle
from app.tools.sql_tools import normalize_name

FPL_BOOTSTRAP_URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
GOOGLE_NEWS_RSS_TEMPLATE = (
    "https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en"
)
FPL_CACHE_TTL_SECONDS = 900  # 15 minutes

FPL_STATUS_LABELS: dict[str, str] = {
    "a": "Available",
    "d": "Doubtful",
    "i": "Injured",
    "s": "Suspended",
    "u": "Unavailable / Transferred Out",
    "n": "Ineligible",
}

_FPL_CACHE: dict[str, Any] = {
    "timestamp": 0.0,
    "data": None,
}


def _fetch_fpl_bootstrap(force_refresh: bool = False) -> dict[str, Any]:
    now = time.monotonic()
    if (
        not force_refresh
        and _FPL_CACHE["data"] is not None
        and (now - float(_FPL_CACHE["timestamp"])) < FPL_CACHE_TTL_SECONDS
    ):
        return _FPL_CACHE["data"]

    resp = httpx.get(
        FPL_BOOTSTRAP_URL,
        timeout=15.0,
        headers={"User-Agent": "xgScout/0.2 (Educational Football Analytics)"},
        follow_redirects=True,
    )
    resp.raise_for_status()
    payload = resp.json()
    _FPL_CACHE["data"] = payload
    _FPL_CACHE["timestamp"] = now
    return payload


def check_fpl_availability(
    player_name: str,
    force_refresh: bool = False,
) -> dict[str, Any]:
    """Check live Premier League injury, suspension, and availability status via official FPL API."""
    query_key = normalize_name(player_name)
    if not query_key:
        return FPLAvailability(
            found=False,
            query_name=player_name,
            note="Empty player_name supplied.",
        ).model_dump()

    try:
        payload = _fetch_fpl_bootstrap(force_refresh=force_refresh)
    except Exception as exc:
        return FPLAvailability(
            found=False,
            query_name=player_name,
            note=f"FPL API temporarily unreachable: {exc}",
        ).model_dump()

    teams_by_id: dict[int, str] = {
        int(t["id"]): str(t["name"]) for t in payload.get("teams", [])
    }
    elements: list[dict[str, Any]] = payload.get("elements", [])

    exact_matches: list[dict[str, Any]] = []
    partial_matches: list[dict[str, Any]] = []

    for el in elements:
        full_name = f"{el.get('first_name', '')} {el.get('second_name', '')}".strip()
        web_name = str(el.get("web_name", "")).strip()
        full_key = normalize_name(full_name)
        web_key = normalize_name(web_name)

        if query_key in {full_key, web_key}:
            exact_matches.append(el)
        elif query_key in full_key or query_key in web_key:
            partial_matches.append(el)

    candidates = exact_matches or partial_matches
    if not candidates:
        return FPLAvailability(
            found=False,
            query_name=player_name,
            note=(
                "Player not listed in the English Premier League FPL feed "
                "(likely plays in La Liga, Serie A, Bundesliga, or Ligue 1). "
                "Use search_player_news for live injury and transfer status."
            ),
        ).model_dump()

    # Prefer candidate with highest current-season FPL minutes
    candidates.sort(key=lambda item: int(item.get("minutes") or 0), reverse=True)
    best = candidates[0]

    full_name = f"{best.get('first_name', '')} {best.get('second_name', '')}".strip()
    status_code = str(best.get("status", ""))
    team_name = teams_by_id.get(int(best.get("team") or 0), "Unknown")

    result = FPLAvailability(
        found=True,
        query_name=player_name,
        player_name=full_name,
        team=team_name,
        status=status_code,
        status_label=FPL_STATUS_LABELS.get(status_code, "Unknown"),
        chance_of_playing_next_round=best.get("chance_of_playing_next_round"),
        news=str(best.get("news") or ""),
        news_added=best.get("news_added"),
        fpl_minutes=int(best.get("minutes") or 0),
        form=str(best.get("form") or ""),
    )
    return result.model_dump()


