"""Deterministic SQLite scouting tools over data/scouting.db.

Security & reliability features:
- Parameterized SQL queries (`?` placeholders) for all filter values.
- Strict allowlist validation for `ORDER BY` metric columns (prevents SQL injection).
- Position/sub-position alias resolution (e.g., 'CB' -> 'Centre-Back', 'Fullback' -> LB/RB).
- Accent-insensitive player lookup with fuzzy fallback suggestions on typos.
"""

from __future__ import annotations

import difflib
import re
import sqlite3
import unicodedata
from pathlib import Path
from typing import Any

from app.config import settings
from app.schemas.scouting import PlayerProfile

ALLOWED_SORT_COLUMNS: set[str] = {
    "minutes",
    "nineties",
    "age",
    "market_value_eur_m",
    "goals",
    "assists",
    "xg",
    "npxg",
    "xag",
    "xg_p90",
    "npxg_p90",
    "xag_p90",
    "shots_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "prog_receptions_p90",
    "passes_att_p90",
    "pass_cmp_pct",
    "key_passes_p90",
    "sca_p90",
    "gca_p90",
    "touches_p90",
    "succ_takeons_p90",
    "tackles_p90",
    "interceptions_p90",
    "tkl_int_p90",
    "clearances_p90",
    "recoveries_p90",
    "aerial_won_pct",
}

SORT_COLUMN_ALIASES: dict[str, str] = {
    "progressive_passes": "prog_passes_p90",
    "prog_passes": "prog_passes_p90",
    "progressive_carries": "prog_carries_p90",
    "prog_carries": "prog_carries_p90",
    "pass_completion": "pass_cmp_pct",
    "market_value": "market_value_eur_m",
    "value": "market_value_eur_m",
    "tackles_interceptions": "tkl_int_p90",
    "aerial_pct": "aerial_won_pct",
    "npxg_per90": "npxg_p90",
    "xg_per90": "xg_p90",
    "xag_per90": "xag_p90",
    "sca": "sca_p90",
    "takeons": "succ_takeons_p90",
}

SUB_POSITION_ALIASES: dict[str, list[str]] = {
    "cb": ["Centre-Back"],
    "center-back": ["Centre-Back"],
    "center back": ["Centre-Back"],
    "centre-back": ["Centre-Back"],
    "centre back": ["Centre-Back"],
    "lb": ["Left-Back"],
    "left-back": ["Left-Back"],
    "left back": ["Left-Back"],
    "rb": ["Right-Back"],
    "right-back": ["Right-Back"],
    "right back": ["Right-Back"],
    "fb": ["Left-Back", "Right-Back"],
    "fullback": ["Left-Back", "Right-Back"],
    "full-back": ["Left-Back", "Right-Back"],
    "inverted fullback": ["Left-Back", "Right-Back"],
    "dm": ["Defensive Midfield"],
    "cdm": ["Defensive Midfield"],
    "#6": ["Defensive Midfield"],
    "pivot": ["Defensive Midfield"],
    "defensive midfield": ["Defensive Midfield"],
    "defensive midfielder": ["Defensive Midfield"],
    "cm": ["Central Midfield"],
    "#8": ["Central Midfield"],
    "central midfield": ["Central Midfield"],
    "central midfielder": ["Central Midfield"],
    "am": ["Attacking Midfield"],
    "cam": ["Attacking Midfield"],
    "#10": ["Attacking Midfield"],
    "attacking midfield": ["Attacking Midfield"],
    "attacking midfielder": ["Attacking Midfield"],
    "lw": ["Left Winger"],
    "left winger": ["Left Winger"],
    "rw": ["Right Winger"],
    "right winger": ["Right Winger"],
    "winger": ["Left Winger", "Right Winger"],
    "inside forward": ["Left Winger", "Right Winger", "Second Striker"],
    "inverted winger": ["Left Winger", "Right Winger"],
    "lm": ["Left Midfield"],
    "left midfield": ["Left Midfield"],
    "rm": ["Right Midfield"],
    "right midfield": ["Right Midfield"],
    "st": ["Centre-Forward"],
    "cf": ["Centre-Forward"],
    "#9": ["Centre-Forward"],
    "striker": ["Centre-Forward"],
    "center-forward": ["Centre-Forward"],
    "centre-forward": ["Centre-Forward"],
    "ss": ["Second Striker"],
    "second striker": ["Second Striker"],
    "gk": ["Goalkeeper"],
    "goalkeeper": ["Goalkeeper"],
}

DEFAULT_COMPARISON_METRICS: list[str] = [
    "minutes",
    "market_value_eur_m",
    "xg_p90",
    "npxg_p90",
    "xag_p90",
    "sca_p90",
    "prog_passes_p90",
    "prog_carries_p90",
    "pass_cmp_pct",
    "succ_takeons_p90",
    "tkl_int_p90",
    "recoveries_p90",
    "aerial_won_pct",
]


def normalize_name(name: str) -> str:
    """Lowercase, strip accents and punctuation for cross-dataset name lookups."""
    if not isinstance(name, str):
        return ""
    decomposed = unicodedata.normalize("NFKD", name)
    ascii_only = decomposed.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^a-z0-9\s]", "", ascii_only.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def _get_connection(db_path: Path | None = None) -> sqlite3.Connection:
    target = db_path or settings.sqlite_db_path
    if not target.exists():
        raise FileNotFoundError(
            f"SQLite scouting DB not found at '{target}'. Run `python scripts/build_db.py` first."
        )
    conn = sqlite3.connect(target)
    conn.row_factory = sqlite3.Row
    return conn


def _resolve_sort_column(sort_by: str) -> str:
    key = sort_by.strip().lower()
    key = SORT_COLUMN_ALIASES.get(key, key)
    if key not in ALLOWED_SORT_COLUMNS:
        valid = ", ".join(sorted(ALLOWED_SORT_COLUMNS))
        raise ValueError(f"Invalid sort_by column '{sort_by}'. Allowed columns: {valid}")
    return key


def _resolve_sub_positions(sub_position: str) -> list[str]:
    """Expand shorthand or comma-separated sub-positions into canonical Transfermarkt labels."""
    resolved: list[str] = []
    for raw_part in sub_position.split(","):
        cleaned = raw_part.strip()
        if not cleaned:
            continue
        mapped = SUB_POSITION_ALIASES.get(cleaned.lower(), [cleaned])
        for item in mapped:
            if item not in resolved:
                resolved.append(item)
    return resolved


def _row_to_profile_dict(row: sqlite3.Row) -> dict[str, Any]:
    profile = PlayerProfile.model_validate(dict(row))
    return profile.model_dump()


def list_leagues_and_positions(db_path: Path | None = None) -> dict[str, Any]:
    """Return available leagues, position codes, sub-positions, and sortable metrics in scouting.db."""
    with _get_connection(db_path) as conn:
        total_players = conn.execute("SELECT COUNT(*) FROM players").fetchone()[0]
        leagues = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT league FROM players WHERE league IS NOT NULL ORDER BY league"
            ).fetchall()
        ]
        sub_positions = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT sub_position FROM players WHERE sub_position IS NOT NULL ORDER BY sub_position"
            ).fetchall()
        ]
        pos_groups = [
            r[0]
            for r in conn.execute(
                "SELECT DISTINCT pos_group FROM players WHERE pos_group IS NOT NULL ORDER BY pos_group"
            ).fetchall()
        ]

    return {
        "total_players": total_players,
        "leagues": leagues,
        "pos_groups": pos_groups,
        "sub_positions": sub_positions,
        "sortable_metrics": sorted(ALLOWED_SORT_COLUMNS),
    }


