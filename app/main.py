"""FastAPI application entrypoint with WAL SQLite checkpointing, CORS, and SSE streaming.

Run locally:
    uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
"""

from __future__ import annotations

import asyncio
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.agents import (
    CommitteeLLMBackend,
    MissingGeminiAPIKeyError,
    build_recruitment_graph,
)
from app.api import AppRuntime, api_v1_router
from app.config import settings
from app.persistence import ManagedSqliteCheckpointer, SessionStore
from app.tools.rag_tools import PLAYBOOKS_COLLECTION, _get_chroma_client, index_knowledge_base


def _warm_chroma_if_empty() -> None:
    """Ensure all Markdown tactical playbooks in `knowledge_base/` are indexed in ChromaDB."""
    try:
        client = _get_chroma_client()
        existing = {c.name for c in client.list_collections()}
        expected_min = len(list(settings.knowledge_base_dir.glob("*.md"))) * 3
        if (
            PLAYBOOKS_COLLECTION not in existing
            or client.get_collection(PLAYBOOKS_COLLECTION).count() < expected_min
        ):
            index_knowledge_base(reset=False)
    except Exception:
        pass


def create_app(
    *,
    llm_backend: CommitteeLLMBackend | None = None,
    checkpoint_db_path: Path | None = None,
) -> FastAPI:
    """Factory creating a configured FastAPI instance (supports isolated test DBs & mock LLMs)."""

    @asynccontextmanager
    async def lifespan(application: FastAPI) -> AsyncIterator[None]:
        target_cp_path = checkpoint_db_path or settings.checkpoint_db_path
        checkpointer = ManagedSqliteCheckpointer(db_path=target_cp_path)
        session_store = SessionStore(db_path=target_cp_path)

        await asyncio.to_thread(_warm_chroma_if_empty)

        compiled_graph = build_recruitment_graph(
            backend=llm_backend,
            checkpointer=checkpointer.saver,
            fetch_live_feeds=True,
        )

        application.state.runtime = AppRuntime(
            checkpointer=checkpointer,
            session_store=session_store,
            default_graph=compiled_graph,
            llm_backend=llm_backend,
        )
        try:
            yield
        finally:
            checkpointer.close()

    application = FastAPI(
        title="xgScout — AI Football Scouting & Recruitment Committee API",
        description=(
            "Production multi-agent football recruitment backend powered by LangGraph, "
            "Gemini, ChromaDB RAG, SQLite Top-5-League + Transfermarkt stats, and SSE streaming."
        ),
        version="0.4.0",
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["X-Thread-ID"],
    )

    @application.exception_handler(MissingGeminiAPIKeyError)
    async def handle_missing_gemini_key(
        _request: Request,
        exc: MissingGeminiAPIKeyError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=503,
            content={
                "error": "gemini_api_key_missing",
                "detail": str(exc),
            },
        )

    @application.exception_handler(ValueError)
    async def handle_value_error(
        _request: Request,
        exc: ValueError,
    ) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={
                "error": "invalid_parameter",
                "detail": str(exc),
            },
        )

    @application.get("/", tags=["Root"])
    async def root() -> dict[str, str]:
        return {
            "service": "xgScout API",
            "version": "0.4.0",
            "docs": "/docs",
            "health": "/api/v1/health",
        }

    application.include_router(api_v1_router)
    return application


app = create_app()
