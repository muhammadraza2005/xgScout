"""Build the local SQLite scouting database from verified free open datasets.

Sources (zero paywall, zero API key):
1. FBref Top-5-League Player Stats (2024/25) — advanced performance metrics
2. Transfermarkt Open Datasets (dcaribou/transfermarkt-datasets on Cloudflare R2)
   — market value (€), contract expiry, sub-position, preferred foot, height

Usage:
    python scripts/build_db.py            # uses cached data/raw/ if present
    python scripts/build_db.py --refresh  # re-downloads raw files first
"""

from __future__ import annotations

import argparse
import re
import sqlite3
import unicodedata
from pathlib import Path
from urllib.request import urlretrieve

import pandas as pd

RAW_DIR = Path("data/raw")
DB_PATH = Path("data/scouting.db")

FBREF_URL = (
    "https://raw.githubusercontent.com/Gnordh1/TCC_ML_Precificacao_Jogadores/"
    "main/players_data-2024_2025.csv"
)
TM_PLAYERS_URL = (
    "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/players.csv.gz"
)
TM_CLUBS_URL = (
    "https://pub-e682421888d945d684bcae8890b0ec20.r2.dev/data/clubs.csv.gz"
)

FBREF_FILE = RAW_DIR / "fbref_players_2024_2025.csv"
TM_PLAYERS_FILE = RAW_DIR / "tm_players.csv.gz"
TM_CLUBS_FILE = RAW_DIR / "tm_clubs.csv.gz"


def normalize_name(name: str) -> str:
    """Lowercase, strip accents and punctuation for reliable cross-dataset matching."""
    if not isinstance(name, str):
        return ""
    decomposed = unicodedata.normalize("NFKD", name)
    ascii_only = decomposed.encode("ascii", "ignore").decode("ascii")
    cleaned = re.sub(r"[^a-z0-9\s]", "", ascii_only.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


def clean_league_name(comp: str) -> str:
    """Turn 'eng Premier League' -> 'Premier League'."""
    if not isinstance(comp, str):
        return ""
    parts = comp.strip().split(" ", 1)
    if len(parts) == 2 and len(parts[0]) <= 3 and parts[0].islower():
        return parts[1]
    return comp.strip()


def clean_nation(nation: str) -> str:
    """Turn 'eng ENG' -> 'ENG'."""
    if not isinstance(nation, str):
        return ""
    parts = nation.strip().split()
    return parts[-1] if parts else ""


def ensure_raw_files(refresh: bool = False) -> None:
    RAW_DIR.mkdir(parents=True, exist_ok=True)
    downloads = [
        (FBREF_URL, FBREF_FILE),
        (TM_PLAYERS_URL, TM_PLAYERS_FILE),
        (TM_CLUBS_URL, TM_CLUBS_FILE),
    ]
    for url, dest in downloads:
        if refresh or not dest.exists():
            print(f"Downloading {dest.name}...")
            urlretrieve(url, dest)
        else:
            print(f"Using cached {dest}")


def safe_per90(series: pd.Series, nineties: pd.Series) -> pd.Series:
    n = pd.to_numeric(nineties, errors="coerce").replace(0, float("nan"))
    val = pd.to_numeric(series, errors="coerce")
    return (val / n).astype(float).round(2)


def map_fbref_pos_to_tm(pos_group: str) -> str:
    """Map FBref primary position ('DF', 'MF,FW', 'GK') to Transfermarkt position bucket."""
    if not isinstance(pos_group, str):
        return ""
    primary = pos_group.split(",")[0].strip().upper()
    return {
        "GK": "Goalkeeper",
        "DF": "Defender",
        "MF": "Midfield",
        "FW": "Attack",
    }.get(primary, "")


def build_database(refresh: bool = False) -> None:
    ensure_raw_files(refresh=refresh)

    print("Loading FBref player stats...")
    fbref = pd.read_csv(FBREF_FILE, low_memory=False)

    # Deduplicate players who transferred mid-season by keeping their highest-minutes row
    min_num = pd.to_numeric(fbref["Min"], errors="coerce").fillna(0)
    fbref = fbref.assign(Min_num=min_num).sort_values(
        "Min_num", ascending=False
    ).drop_duplicates(subset=["Player", "Born"], keep="first")

    nineties = pd.to_numeric(fbref["90s"], errors="coerce")

    players_df = pd.DataFrame(
        {
            "player_name": fbref["Player"].astype(str).str.strip(),
            "name_key": fbref["Player"].apply(normalize_name),
            "nation": fbref["Nation"].apply(clean_nation),
            "pos_group": fbref["Pos"].astype(str).str.strip(),
            "squad": fbref["Squad"].astype(str).str.strip(),
            "league": fbref["Comp"].apply(clean_league_name),
            "age": pd.to_numeric(fbref["Age"], errors="coerce"),
            "born_year": pd.to_numeric(fbref["Born"], errors="coerce"),
            "matches_played": pd.to_numeric(fbref["MP"], errors="coerce").fillna(0).astype(int),
            "starts": pd.to_numeric(fbref["Starts"], errors="coerce").fillna(0).astype(int),
            "minutes": fbref["Min_num"].astype(int),
            "nineties": nineties.round(2),
            # Attacking totals & per-90
            "goals": pd.to_numeric(fbref["Gls"], errors="coerce").fillna(0).astype(int),
            "assists": pd.to_numeric(fbref["Ast"], errors="coerce").fillna(0).astype(int),
            "xg": pd.to_numeric(fbref["xG"], errors="coerce").round(2),
            "npxg": pd.to_numeric(fbref["npxG"], errors="coerce").round(2),
            "xag": pd.to_numeric(fbref["xAG"], errors="coerce").round(2),
            "xg_p90": safe_per90(fbref["xG"], nineties),
            "npxg_p90": safe_per90(fbref["npxG"], nineties),
            "xag_p90": safe_per90(fbref["xAG"], nineties),
            "shots_p90": pd.to_numeric(fbref["Sh/90"], errors="coerce").round(2),
            # Progression & passing
            "prog_passes_p90": safe_per90(fbref["PrgP"], nineties),
            "prog_carries_p90": safe_per90(fbref["PrgC"], nineties),
            "prog_receptions_p90": safe_per90(fbref["PrgR"], nineties),
            "passes_att_p90": safe_per90(fbref["Att"], nineties),
            "pass_cmp_pct": pd.to_numeric(fbref["Cmp%"], errors="coerce").round(1),
            "key_passes_p90": safe_per90(fbref["KP"], nineties),
            "sca_p90": pd.to_numeric(fbref["SCA90"], errors="coerce").round(2),
            "gca_p90": pd.to_numeric(fbref["GCA90"], errors="coerce").round(2),
            # Possession & 1v1
            "touches_p90": safe_per90(fbref["Touches"], nineties),
            "succ_takeons_p90": safe_per90(fbref["Succ"], nineties),
            # Defending & aerials
            "tackles_p90": safe_per90(fbref["Tkl"], nineties),
            "interceptions_p90": safe_per90(fbref["Int"], nineties),
            "tkl_int_p90": safe_per90(fbref["Tkl+Int"], nineties),
            "clearances_p90": safe_per90(fbref["Clr"], nineties),
            "recoveries_p90": safe_per90(fbref["Recov"], nineties),
            "aerial_won_pct": pd.to_numeric(fbref["Won%"], errors="coerce").round(1),
            # Discipline
            "yellow_cards": pd.to_numeric(fbref["CrdY"], errors="coerce").fillna(0).astype(int),
            "red_cards": pd.to_numeric(fbref["CrdR"], errors="coerce").fillna(0).astype(int),
        }
    )

    print("Loading Transfermarkt open player valuations...")
    tm = pd.read_csv(TM_PLAYERS_FILE, low_memory=False)
    tm["name_key"] = tm["name"].apply(normalize_name)
    tm["tm_born_year"] = pd.to_datetime(tm["date_of_birth"], errors="coerce").dt.year
    tm["last_season_num"] = pd.to_numeric(tm["last_season"], errors="coerce").fillna(0)
    tm["mv_num"] = pd.to_numeric(tm["market_value_in_eur"], errors="coerce")

    # Prefer most recent active Transfermarkt entry per (name_key, birth_year, position)
    tm_sorted = tm.sort_values(
        ["last_season_num", "mv_num"], ascending=[False, False], na_position="last"
    )
    tm_cols = [
        "sub_position",
        "foot",
        "height_in_cm",
        "contract_expiration_date",
        "market_value_in_eur",
        "highest_market_value_in_eur",
        "url",
    ]
    tm_by_name_year_pos = tm_sorted.drop_duplicates(
        subset=["name_key", "tm_born_year", "position"], keep="first"
    )[["name_key", "tm_born_year", "position"] + tm_cols]

    tm_by_name_year = tm_sorted.drop_duplicates(
        subset=["name_key", "tm_born_year"], keep="first"
    )[["name_key", "tm_born_year"] + tm_cols]

    # Fallback lookup by (name_key, position) so same-name players in different positions don't collide
    tm_by_name_pos = tm_sorted.drop_duplicates(
        subset=["name_key", "position"], keep="first"
    )[["name_key", "position"] + tm_cols]

    players_df["tm_pos_bucket"] = players_df["pos_group"].apply(map_fbref_pos_to_tm)

    # 1. Exact join on (name_key, born_year, position)
    merged = players_df.merge(
        tm_by_name_year_pos,
        left_on=["name_key", "born_year", "tm_pos_bucket"],
        right_on=["name_key", "tm_born_year", "position"],
        how="left",
    ).drop(columns=["tm_born_year", "position"])

    # 2. Secondary join on (name_key, born_year) for hybrid players (e.g., wingback/winger)
    unmatched = merged["sub_position"].isna()
    if unmatched.any():
        sec = merged.loc[unmatched, ["name_key", "born_year"]].merge(
            tm_by_name_year,
            left_on=["name_key", "born_year"],
            right_on=["name_key", "tm_born_year"],
            how="left",
        )
        for col in tm_cols:
            merged.loc[unmatched, col] = sec[col].values

    # 3. Fallback join on (name_key, position) if DOB is missing
    unmatched = merged["sub_position"].isna()
    if unmatched.any():
        fb = merged.loc[unmatched, ["name_key", "tm_pos_bucket"]].merge(
            tm_by_name_pos,
            left_on=["name_key", "tm_pos_bucket"],
            right_on=["name_key", "position"],
            how="left",
        )
        for col in tm_cols:
            merged.loc[unmatched, col] = fb[col].values

    merged = merged.drop(columns=["tm_pos_bucket"]).rename(columns={"url": "tm_url"})
    merged["market_value_eur_m"] = (
        pd.to_numeric(merged["market_value_in_eur"], errors="coerce") / 1_000_000
    ).round(2)

    # Load clubs reference table too
    clubs_df = pd.read_csv(TM_CLUBS_FILE, low_memory=False)[
        [
            "club_id",
            "name",
            "domestic_competition_id",
            "squad_size",
            "average_age",
            "stadium_name",
            "net_transfer_record",
            "last_season",
        ]
    ]

    # Write to SQLite with useful indexes for fast Data Scout queries
    DB_PATH.parent.mkdir(parents=True, exist_ok=True)
    if DB_PATH.exists():
        DB_PATH.unlink()

    with sqlite3.connect(DB_PATH) as conn:
        merged.to_sql("players", conn, if_exists="replace", index=False)
        clubs_df.to_sql("clubs", conn, if_exists="replace", index=False)

        conn.execute("CREATE INDEX idx_players_name_key ON players(name_key)")
        conn.execute("CREATE INDEX idx_players_pos ON players(pos_group, sub_position)")
        conn.execute("CREATE INDEX idx_players_age_min ON players(age, minutes)")
        conn.execute("CREATE INDEX idx_players_mv ON players(market_value_eur_m)")
        conn.execute("CREATE INDEX idx_players_league ON players(league)")
        conn.commit()

    matched_mv = merged["market_value_eur_m"].notna().sum()
    print(f"\nBuilt {DB_PATH} successfully!")
    print(f"  Total Top-5-League players : {len(merged):,}")
    print(f"  Matched with Transfermarkt : {matched_mv:,} ({matched_mv / len(merged):.1%})")
    print(f"  Total clubs reference rows : {len(clubs_df):,}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Build local football scouting SQLite DB.")
    parser.add_argument("--refresh", action="store_true", help="Re-download raw CSVs.")
    args = parser.parse_args()
    build_database(refresh=args.refresh)
