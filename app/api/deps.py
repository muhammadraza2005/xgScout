"""FastAPI runtime state container and `Depends(...)` providers."""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import Request
from langgraph.graph.state import CompiledStateGraph

from app.agents import (
    CommitteeLLMBackend,
    MissingGeminiAPIKeyError,
    build_recruitment_graph,
    build_tactical_briefing_graph,
    has_gemini_api_key,
)
from app.persistence import ManagedSqliteCheckpointer, SessionStore


@dataclass
class AppRuntime:
    """Lifespan-managed resources shared across FastAPI routes."""

    checkpointer: ManagedSqliteCheckpointer
    session_store: SessionStore
    default_graph: CompiledStateGraph
    llm_backend: CommitteeLLMBackend | None = None

    def is_llm_ready(self) -> bool:
        return self.llm_backend is not None or has_gemini_api_key()

    def ensure_llm_available(self) -> None:
        if not self.is_llm_ready():
            raise MissingGeminiAPIKeyError(
                "GEMINI_API_KEY is not configured. Copy `.env.example` to `.env`, add your "
                "Google AI Studio key, and restart the FastAPI server."
            )

    def get_graph(self, fetch_live_feeds: bool = True) -> CompiledStateGraph:
        if fetch_live_feeds:
            return self.default_graph
        return build_recruitment_graph(
            backend=self.llm_backend,
            checkpointer=self.checkpointer.saver,
            fetch_live_feeds=False,
        )

    def get_tactical_graph(self, fetch_live_feeds: bool = True) -> CompiledStateGraph:
        return build_tactical_briefing_graph(
            backend=self.llm_backend,
            fetch_live_feeds=fetch_live_feeds,
        )


def get_runtime(request: Request) -> AppRuntime:
    runtime: AppRuntime | None = getattr(request.app.state, "runtime", None)
    if runtime is None:
        raise RuntimeError("FastAPI AppRuntime not initialized. Ensure lifespan ran on startup.")
    return runtime
