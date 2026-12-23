"""REST endpoints for ChromaDB tactical playbook RAG indexing and semantic search."""

from __future__ import annotations

import asyncio
from typing import Any

from fastapi import APIRouter, Query

from app.schemas.api import KnowledgeIndexRequest
from app.tools.rag_tools import index_knowledge_base, search_tactical_knowledge

router = APIRouter(prefix="/knowledge", tags=["Tactical RAG & Memory"])


@router.post("/index")
async def api_index_knowledge_base(
    payload: KnowledgeIndexRequest | None = None,
) -> dict[str, Any]:
    """Chunk and upsert Markdown tactical role playbooks into ChromaDB."""
    reset = payload.reset if payload is not None else False
    return await asyncio.to_thread(index_knowledge_base, reset=reset)


@router.get("/search")
async def api_search_knowledge(
    q: str = Query(..., min_length=2, description="Semantic tactical search query."),
    top_k: int = Query(default=4, ge=1, le=12),
    include_past_reports: bool = True,
) -> dict[str, Any]:
    """Run cosine semantic search across tactical playbooks and saved past reports."""
    chunks = await asyncio.to_thread(
        search_tactical_knowledge,
        query=q,
        top_k=top_k,
        include_past_reports=include_past_reports,
    )
    return {"count": len(chunks), "chunks": chunks}
