"""Tool exports for xgScout (SQLite, ChromaDB RAG, Live APIs, and MCP Server)."""

from app.tools.live_tools import check_fpl_availability, search_player_news
from app.tools.mcp_server import mcp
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

__all__ = [
    "check_fpl_availability",
    "compare_players",
    "get_player_profile",
    "get_squad_tactical_profile",
    "index_knowledge_base",
    "list_leagues_and_positions",
    "list_squads",
    "mcp",
    "save_scouting_report_to_memory",
    "search_player_news",
    "search_players",
    "search_tactical_knowledge",
]
