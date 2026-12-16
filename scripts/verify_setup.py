"""Quick health check for Module 1: SQLite DB, FPL public API, and ddgs live search."""

from __future__ import annotations

import sqlite3
import urllib.parse
import xml.etree.ElementTree as ET
from pathlib import Path

import httpx
from ddgs import DDGS

DB_PATH = Path("data/scouting.db")
FPL_URL = "https://fantasy.premierleague.com/api/bootstrap-static/"
GOOGLE_NEWS_RSS = "https://news.google.com/rss/search?q={query}&hl=en-US&gl=US&ceid=US:en"


def check_sqlite() -> None:
    print("1) Checking local SQLite scouting database...")
    assert DB_PATH.exists(), f"Missing {DB_PATH}. Run `python scripts/build_db.py` first."
    with sqlite3.connect(DB_PATH) as conn:
        total = conn.execute("SELECT COUNT(*) FROM players").fetchone()[0]
        sample = conn.execute(
            """
            SELECT player_name, squad, league, age, sub_position,
                   market_value_eur_m, prog_passes_p90, pass_cmp_pct
            FROM players
            WHERE sub_position = 'Centre-Back'
              AND age <= 23
              AND minutes >= 900
              AND market_value_eur_m <= 25
            ORDER BY prog_passes_p90 DESC
            LIMIT 5
            """
        ).fetchall()

    print(f"   OK — {total:,} players loaded. Sample U23 ball-playing CBs <= €25M:")
    for row in sample:
        print(f"     - {row[0]} ({row[1]}, {row[2]}) | Age {row[3]} | €{row[5]}M | PrgP/90: {row[6]} | Cmp%: {row[7]}%")


def check_fpl_api() -> None:
    print("\n2) Checking live FPL Public API...")
    resp = httpx.get(FPL_URL, timeout=15)
    resp.raise_for_status()
    data = resp.json()
    players = data.get("elements", [])
    injured = [p for p in players if p.get("news")]
    print(f"   OK — {len(players)} live Premier League players fetched ({len(injured)} with injury/availability news).")


def check_live_news() -> None:
    print("\n3) Checking live news search (Google News RSS + ddgs yahoo fallback)...")
    query = urllib.parse.quote_plus("Lucas Beraldo transfer OR injury")
    resp = httpx.get(GOOGLE_NEWS_RSS.format(query=query), timeout=15)
    resp.raise_for_status()
    root = ET.fromstring(resp.text)
    items = root.findall(".//item")[:3]
    assert items, "Google News RSS returned no items."
    print(f"   OK — Google News RSS returned {len(items)} live articles:")
    for it in items:
        print(f"     - {it.findtext('title')}")

    ddgs_results = list(DDGS().text("Premier League transfer news", max_results=2, backend="yahoo"))
    print(f"   OK — ddgs (yahoo backend) returned {len(ddgs_results)} web results.")


if __name__ == "__main__":
    check_sqlite()
    check_fpl_api()
    check_live_news()
    print("\nAll Module 1 data sources verified!")
