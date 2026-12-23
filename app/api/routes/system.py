"""System health diagnostics and LangGraph topology visualization endpoints."""

from __future__ import annotations

import asyncio
import sqlite3

from fastapi import APIRouter, Depends

from app.api.deps import AppRuntime, get_runtime
from app.config import settings
from app.schemas.api import GraphMermaidResponse, HealthResponse
from app.tools.rag_tools import MEMORY_COLLECTION, PLAYBOOKS_COLLECTION, _get_chroma_client

router = APIRouter(tags=["System & Diagnostics"])


def _collect_health_metrics(runtime: AppRuntime) -> HealthResponse:
    player_count = 0
    status_val = "ok"

    if settings.sqlite_db_path.exists():
        with sqlite3.connect(settings.sqlite_db_path) as conn:
            player_count = int(conn.execute("SELECT COUNT(*) FROM players").fetchone()[0])
    else:
        status_val = "degraded"

    pb_chunks = 0
    mem_reports = 0
    try:
        chroma_client = _get_chroma_client()
        existing = {c.name for c in chroma_client.list_collections()}
        if PLAYBOOKS_COLLECTION in existing:
            pb_chunks = chroma_client.get_collection(PLAYBOOKS_COLLECTION).count()
        if MEMORY_COLLECTION in existing:
            mem_reports = chroma_client.get_collection(MEMORY_COLLECTION).count()
    except Exception:
        status_val = "degraded"

    checkpoint_ok = runtime.checkpointer.db_path.exists()

    return HealthResponse(
        status=status_val,  # type: ignore[arg-type]
        sqlite_players_count=player_count,
        chroma_playbook_chunks=pb_chunks,
        chroma_saved_reports=mem_reports,
        checkpoint_db_ready=checkpoint_ok,
        gemini_api_key_configured=runtime.is_llm_ready(),
        gemini_model=settings.gemini_model,
    )


@router.get("/health", response_model=HealthResponse)
async def get_health(runtime: AppRuntime = Depends(get_runtime)) -> HealthResponse:
    """Return operational health across SQLite, ChromaDB, checkpoints, and Gemini config."""
    return await asyncio.to_thread(_collect_health_metrics, runtime)


@router.get("/graph/mermaid", response_model=GraphMermaidResponse)
async def get_graph_mermaid(runtime: AppRuntime = Depends(get_runtime)) -> GraphMermaidResponse:
    """Return the compiled LangGraph Recruitment Committee node list and Mermaid flowchart."""
    drawable = runtime.default_graph.get_graph()
    node_names = [n for n in drawable.nodes.keys() if not n.startswith("__")]
    mermaid_str = drawable.draw_mermaid()
    return GraphMermaidResponse(nodes=node_names, mermaid=mermaid_str)
