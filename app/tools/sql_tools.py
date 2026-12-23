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

SQUAD_ALIASES: dict[str, str] = {
    "psg": "Paris S-G",
    "paris sg": "Paris S-G",
    "paris saint germain": "Paris S-G",
    "man utd": "Manchester Utd",
    "manchester united": "Manchester Utd",
    "man city": "Manchester City",
    "newcastle": "Newcastle Utd",
    "newcastle united": "Newcastle Utd",
    "nottingham forest": "Nott'ham Forest",
    "forest": "Nott'ham Forest",
    "spurs": "Tottenham",
    "tottenham hotspur": "Tottenham",
    "wolves": "Wolves",
    "wolverhampton": "Wolves",
    "brighton and hove albion": "Brighton",
    "west ham united": "West Ham",
    "leicester": "Leicester City",
    "ipswich": "Ipswich Town",
    "atletico": "Atlético Madrid",
    "atletico madrid": "Atlético Madrid",
    "athletic bilbao": "Athletic Club",
    "real betis": "Betis",
    "celta": "Celta Vigo",
    "alaves": "Alavés",
    "leganes": "Leganés",
    "bayern": "Bayern Munich",
    "bayer leverkusen": "Leverkusen",
    "borussia dortmund": "Dortmund",
    "bvb": "Dortmund",
    "eintracht frankfurt": "Eint Frankfurt",
    "frankfurt": "Eint Frankfurt",
    "borussia monchengladbach": "Gladbach",
    "monchengladbach": "Gladbach",
    "leipzig": "RB Leipzig",
    "mainz": "Mainz 05",
    "stuttgart": "Stuttgart",
    "inter milan": "Inter",
    "internazionale": "Inter",
    "ac milan": "Milan",
    "as roma": "Roma",
    "hellas": "Hellas Verona",
    "verona": "Hellas Verona",
    "saint etienne": "Saint-Étienne",
    "st etienne": "Saint-Étienne",
    "olympique lyonnais": "Lyon",
    "olympique marseille": "Marseille",
}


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


def search_players(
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
    db_path: Path | None = None,
) -> list[dict[str, Any]]:
    """Filter and rank Top-5-League players deterministically from SQLite."""
    sort_col = _resolve_sort_column(sort_by)
    safe_limit = max(1, min(int(limit), 25))

    clauses: list[str] = ["minutes >= ?"]
    params: list[Any] = [int(min_minutes)]

    if position:
        pos_clean = position.strip().upper()
        if pos_clean in {"GK", "DF", "MF", "FW"}:
            clauses.append("pos_group LIKE ?")
            params.append(f"%{pos_clean}%")
        elif not sub_position:
            # Agent passed a sub-position name inside `position` (e.g., position='CB')
            sub_position = position

    if sub_position:
        canonical_subs = _resolve_sub_positions(sub_position)
        if canonical_subs:
            placeholders = ", ".join("?" for _ in canonical_subs)
            clauses.append(f"sub_position IN ({placeholders})")
            params.extend(canonical_subs)

    if max_age is not None:
        clauses.append("age <= ?")
        params.append(int(max_age))

    if min_age is not None:
        clauses.append("age >= ?")
        params.append(int(min_age))

    if max_market_value_eur_m is not None:
        clauses.append("market_value_eur_m IS NOT NULL AND market_value_eur_m <= ?")
        params.append(float(max_market_value_eur_m))

    if league:
        leagues_list = [lg.strip() for lg in league.split(",") if lg.strip()]
        if leagues_list:
            placeholders = ", ".join("?" for _ in leagues_list)
            clauses.append(f"league IN ({placeholders})")
            params.extend(leagues_list)

    if preferred_foot:
        foot_clean = preferred_foot.strip().lower()
        if foot_clean in {"left", "right"}:
            clauses.append("foot IN (?, 'both')")
            params.append(foot_clean)
        elif foot_clean == "both":
            clauses.append("foot = 'both'")

    threshold_filters: list[tuple[str, float | None]] = [
        ("prog_passes_p90", min_prog_passes_p90),
        ("prog_carries_p90", min_prog_carries_p90),
        ("pass_cmp_pct", min_pass_cmp_pct),
        ("tkl_int_p90", min_tkl_int_p90),
        ("aerial_won_pct", min_aerial_won_pct),
        ("npxg_p90", min_npxg_p90),
        ("xag_p90", min_xag_p90),
    ]
    for col_name, min_val in threshold_filters:
        if min_val is not None:
            clauses.append(f"{col_name} IS NOT NULL AND {col_name} >= ?")
            params.append(float(min_val))

    # Ensure rows with NULL in the primary sort metric sort last
    clauses.append(f"{sort_col} IS NOT NULL")

    direction = "ASC" if sort_ascending else "DESC"
    where_sql = " AND ".join(clauses)
    query = f"""
        SELECT *
        FROM players
        WHERE {where_sql}
        ORDER BY {sort_col} {direction}, minutes DESC
        LIMIT ?
    """
    params.append(safe_limit)

    with _get_connection(db_path) as conn:
        rows = conn.execute(query, params).fetchall()

    return [_row_to_profile_dict(r) for r in rows]


def get_player_profile(
    player_name: str,
    squad: str | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Fetch a single player's full statistical & contractual record by name (accent-insensitive)."""
    key = normalize_name(player_name)
    if not key:
        return {"found": False, "query": player_name, "error": "Empty player_name provided."}

    with _get_connection(db_path) as conn:
        # 1. Exact normalized match
        if squad:
            rows = conn.execute(
                "SELECT * FROM players WHERE name_key = ? AND LOWER(squad) LIKE ? ORDER BY minutes DESC",
                (key, f"%{squad.strip().lower()}%"),
            ).fetchall()
        else:
            rows = conn.execute(
                "SELECT * FROM players WHERE name_key = ? ORDER BY minutes DESC",
                (key,),
            ).fetchall()

        # 2. Substring / surname match (e.g., 'Beraldo' -> 'lucas beraldo')
        if not rows:
            sql = "SELECT * FROM players WHERE name_key LIKE ?"
            params: list[Any] = [f"%{key}%"]
            if squad:
                sql += " AND LOWER(squad) LIKE ?"
                params.append(f"%{squad.strip().lower()}%")
            sql += " ORDER BY minutes DESC LIMIT 5"
            rows = conn.execute(sql, params).fetchall()

        if rows:
            best = _row_to_profile_dict(rows[0])
            other_matches = [
                f"{r['player_name']} ({r['squad']}, {r['league']})"
                for r in rows[1:5]
            ]
            return {
                "found": True,
                "player": best,
                "other_matches": other_matches,
            }

        # 3. Fuzzy typo recovery suggestions
        all_names = [
            (r["name_key"], r["player_name"], r["squad"])
            for r in conn.execute("SELECT name_key, player_name, squad FROM players").fetchall()
        ]
        key_to_display: dict[str, str] = {}
        for nk, pname, sq in all_names:
            if nk and nk not in key_to_display:
                key_to_display[nk] = f"{pname} ({sq})"

        close_keys = difflib.get_close_matches(key, list(key_to_display.keys()), n=5, cutoff=0.55)
        suggestions = [key_to_display[k] for k in close_keys]

    return {
        "found": False,
        "query": player_name,
        "suggestions": suggestions,
    }


def compare_players(
    player_names: list[str],
    metrics: list[str] | None = None,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Compare 2 to 6 players side-by-side across key per-90, percentage, and market metrics."""
    if not player_names or len(player_names) < 2:
        raise ValueError("Provide at least 2 player names to compare.")

    selected_metrics = DEFAULT_COMPARISON_METRICS
    if metrics:
        selected_metrics = [_resolve_sort_column(m) for m in metrics]

    found_profiles: list[dict[str, Any]] = []
    missing_queries: list[dict[str, Any]] = []

    for name in player_names[:6]:
        res = get_player_profile(name, db_path=db_path)
        if res.get("found"):
            found_profiles.append(res["player"])
        else:
            missing_queries.append(res)

    comparison_rows: list[dict[str, Any]] = []
    for p in found_profiles:
        entry: dict[str, Any] = {
            "player_name": p["player_name"],
            "squad": p["squad"],
            "league": p["league"],
            "age": p["age"],
            "sub_position": p["sub_position"],
            "foot": p["foot"],
            "contract_expiration_date": p["contract_expiration_date"],
        }
        for m in selected_metrics:
            entry[m] = p.get(m)
        comparison_rows.append(entry)

    # Compute leader per metric (lower is better for market_value_eur_m, higher is better otherwise)
    metric_leaders: dict[str, dict[str, Any]] = {}
    for m in selected_metrics:
        valid_pairs = [
            (p["player_name"], p.get(m))
            for p in found_profiles
            if p.get(m) is not None
        ]
        if not valid_pairs:
            continue
        if m == "market_value_eur_m":
            leader_name, leader_val = min(valid_pairs, key=lambda item: float(item[1]))
            note = "lowest_cost"
        else:
            leader_name, leader_val = max(valid_pairs, key=lambda item: float(item[1]))
            note = "highest"
        metric_leaders[m] = {
            "leader": leader_name,
            "value": leader_val,
            "criterion": note,
        }

    return {
        "players_compared": [p["player_name"] for p in found_profiles],
        "metrics": selected_metrics,
        "comparison": comparison_rows,
        "metric_leaders": metric_leaders,
        "not_found": missing_queries,
    }


def list_squads(
    league: str | None = None,
    db_path: Path | None = None,
) -> list[dict[str, Any]]:
    """List all Top-5 European League squads in scouting.db with aggregate squad stats."""
    sql = """
        SELECT
            squad,
            league,
            COUNT(*) AS player_count,
            ROUND(AVG(age), 1) AS avg_age,
            SUM(goals) AS total_goals,
            ROUND(SUM(COALESCE(market_value_eur_m, 0)), 1) AS total_market_value_eur_m
        FROM players
    """
    params: list[Any] = []
    if league and league.strip():
        sql += " WHERE league = ?"
        params.append(league.strip())
    sql += " GROUP BY squad, league ORDER BY league ASC, squad ASC"

    with _get_connection(db_path) as conn:
        rows = conn.execute(sql, params).fetchall()

    return [dict(r) for r in rows]


def _resolve_squad_name(query_squad: str, conn: sqlite3.Connection) -> tuple[str | None, list[str]]:
    """Resolve user squad input ('PSG', 'Man Utd', 'Atletico Madrid') to canonical DB `squad`."""
    all_squads = [
        str(r[0])
        for r in conn.execute("SELECT DISTINCT squad FROM players ORDER BY squad").fetchall()
    ]
    norm_query = normalize_name(query_squad)
    if not norm_query:
        return None, all_squads[:5]

    if norm_query in SQUAD_ALIASES:
        target = SQUAD_ALIASES[norm_query]
        if target in all_squads:
            return target, []

    norm_map: dict[str, str] = {normalize_name(sq): sq for sq in all_squads}
    if norm_query in norm_map:
        return norm_map[norm_query], []

    for nk, sq in norm_map.items():
        if norm_query in nk or nk in norm_query:
            return sq, []

    close = difflib.get_close_matches(norm_query, list(norm_map.keys()), n=5, cutoff=0.5)
    return None, [norm_map[k] for k in close]


def get_squad_tactical_profile(
    squad_name: str,
    db_path: Path | None = None,
) -> dict[str, Any]:
    """Compute a deterministic matchday squad profile, key threats, progression hubs, and weak spots."""
    with _get_connection(db_path) as conn:
        canonical_squad, suggestions = _resolve_squad_name(squad_name, conn)
        if canonical_squad is None:
            return {
                "found": False,
                "query": squad_name,
                "suggestions": suggestions,
            }

        rows = conn.execute(
            "SELECT * FROM players WHERE squad = ? ORDER BY minutes DESC",
            (canonical_squad,),
        ).fetchall()

    players = [_row_to_profile_dict(r) for r in rows]
    league = players[0]["league"] if players else "Unknown"

    regulars = [p for p in players if int(p.get("minutes") or 0) >= 450]
    if len(regulars) < 8:
        regulars = players[:11]

    def _avg(metric: str, subset: list[dict[str, Any]]) -> float:
        vals = [float(p[metric]) for p in subset if p.get(metric) is not None]
        return round(sum(vals) / len(vals), 2) if vals else 0.0

    outfield_regulars = [p for p in regulars if p.get("pos_group") != "GK"]
    avg_cmp = _avg("pass_cmp_pct", outfield_regulars)
    avg_prgp = _avg("prog_passes_p90", outfield_regulars)
    avg_prgc = _avg("prog_carries_p90", outfield_regulars)
    avg_tkl_int = _avg("tkl_int_p90", outfield_regulars)
    avg_aerial = _avg("aerial_won_pct", outfield_regulars)
    avg_sca = _avg("sca_p90", outfield_regulars)

    style_tags: list[str] = []
    if avg_cmp >= 83.5 and avg_prgp >= 4.0:
        style_tags.append("Possession & Progressive Build-Up")
    elif avg_cmp < 80.0:
        style_tags.append("Direct / Low-Possession Block")
    else:
        style_tags.append("Balanced Mid-Block Structure")

    if avg_prgc >= 1.9:
        style_tags.append("High Ball-Carrying & Transition Threat")
    if avg_tkl_int >= 2.25:
        style_tags.append("Aggressive Ball-Winning / Pressing")
    if avg_aerial >= 53.5:
        style_tags.append("Aerially Dominant")

    def _compact_player(p: dict[str, Any]) -> dict[str, Any]:
        return {
            "player_name": p["player_name"],
            "pos_group": p["pos_group"],
            "sub_position": p["sub_position"],
            "age": p["age"],
            "foot": p["foot"],
            "minutes": p["minutes"],
            "goals": p["goals"],
            "assists": p["assists"],
            "npxg_p90": p["npxg_p90"],
            "xag_p90": p["xag_p90"],
            "sca_p90": p["sca_p90"],
            "prog_passes_p90": p["prog_passes_p90"],
            "prog_carries_p90": p["prog_carries_p90"],
            "pass_cmp_pct": p["pass_cmp_pct"],
            "tkl_int_p90": p["tkl_int_p90"],
            "aerial_won_pct": p["aerial_won_pct"],
            "yellow_cards": p["yellow_cards"],
            "red_cards": p["red_cards"],
            "market_value_eur_m": p["market_value_eur_m"],
        }

    top_goal_threats = sorted(
        outfield_regulars,
        key=lambda p: (float(p.get("npxg_p90") or 0.0), int(p.get("goals") or 0)),
        reverse=True,
    )[:3]

    top_progression_hubs = sorted(
        outfield_regulars,
        key=lambda p: float(p.get("prog_passes_p90") or 0.0),
        reverse=True,
    )[:3]

    top_creators = sorted(
        outfield_regulars,
        key=lambda p: (float(p.get("sca_p90") or 0.0), float(p.get("xag_p90") or 0.0)),
        reverse=True,
    )[:3]

    # Identify exploitable statistical triggers among starters (>= 600 mins)
    starters = [p for p in outfield_regulars if int(p.get("minutes") or 0) >= 600] or outfield_regulars
    weak_triggers: list[dict[str, Any]] = []
    for p in starters:
        pos = str(p.get("pos_group") or "")
        sub = str(p.get("sub_position") or p.get("pos_group") or "")
        cmp_val = p.get("pass_cmp_pct")
        aer_val = p.get("aerial_won_pct")
        yc = int(p.get("yellow_cards") or 0)
        rc = int(p.get("red_cards") or 0)

        if "DF" in pos and cmp_val is not None and float(cmp_val) < 81.5:
            weak_triggers.append(
                {
                    "player_name": p["player_name"],
                    "sub_position": sub,
                    "trigger_type": "Pressing Trigger (Build-Up)",
                    "detail": f"{cmp_val}% pass completion across {p['minutes']} mins",
                }
            )
        if "DF" in pos and aer_val is not None and float(aer_val) < 52.0:
            weak_triggers.append(
                {
                    "player_name": p["player_name"],
                    "sub_position": sub,
                    "trigger_type": "Aerial Mismatch Target",
                    "detail": f"{aer_val}% aerial duel win rate ({p['minutes']} mins)",
                }
            )
        if yc >= 6 or rc >= 1:
            weak_triggers.append(
                {
                    "player_name": p["player_name"],
                    "sub_position": sub,
                    "trigger_type": "Discipline / 1v1 Foul Risk",
                    "detail": f"{yc} yellows, {rc} reds in {p['minutes']} mins",
                }
            )

    return {
        "found": True,
        "squad": canonical_squad,
        "league": league,
        "squad_size": len(players),
        "total_goals": sum(int(p.get("goals") or 0) for p in players),
        "total_market_value_eur_m": round(
            sum(float(p.get("market_value_eur_m") or 0.0) for p in players), 1
        ),
        "tactical_style_tags": style_tags,
        "outfield_averages": {
            "pass_cmp_pct": avg_cmp,
            "prog_passes_p90": avg_prgp,
            "prog_carries_p90": avg_prgc,
            "sca_p90": avg_sca,
            "tkl_int_p90": avg_tkl_int,
            "aerial_won_pct": avg_aerial,
        },
        "core_xi": [_compact_player(p) for p in players[:11]],
        "top_goal_threats": [_compact_player(p) for p in top_goal_threats],
        "top_progression_hubs": [_compact_player(p) for p in top_progression_hubs],
        "top_chance_creators": [_compact_player(p) for p in top_creators],
        "statistical_vulnerabilities": weak_triggers[:6],
    }
