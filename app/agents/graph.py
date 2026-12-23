"""LangGraph Multi-Agent Recruitment Committee assembly and execution entrypoints.

Graph Topology:
    START
      │
      ▼
  brief_parser
      │
      ▼
  data_scout ◄──────────────────────────────────────┐
      │                                             │
      ├───────────────────────┐                     │
      ▼                       ▼                     │ (conditional reflection loop
tactical_analyst         market_scout               │  if rejected & rev < MAX_REVISIONS)
      │                       │                     │
      └───────────┬───────────┘                     │
                  ▼                                 │
          sporting_director ────────────────────────┘
                  │
                  ▼ (approved or circuit-breaker reached)
          report_synthesizer
                  │
                  ▼
                 END
"""

from __future__ import annotations

import uuid
from typing import Any, TypeVar

from langchain_core.tools import BaseTool
from langgraph.checkpoint.base import BaseCheckpointSaver
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.checkpoint.serde.jsonplus import JsonPlusSerializer
from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph
from pydantic import BaseModel

from app.agents.llm import CommitteeLLMBackend, get_default_backend
from app.agents.nodes import (
    make_brief_parser_node,
    make_data_scout_node,
    make_market_risk_scout_node,
    make_report_synthesizer_node,
    make_sporting_director_critic_node,
    make_tactical_analyst_node,
    route_after_director_review,
)
from app.agents.state import CommitteeState, MAX_REVISIONS

SchemaT = TypeVar("SchemaT", bound=BaseModel)

CHECKPOINT_ALLOWED_TYPES: list[tuple[str, str]] = [
    ("app.schemas.scouting", "ScoutingBrief"),
    ("app.schemas.scouting", "PlayerProfile"),
    ("app.schemas.scouting", "KnowledgeChunk"),
    ("app.schemas.scouting", "FPLAvailability"),
    ("app.schemas.scouting", "NewsArticle"),
    ("app.schemas.scouting", "PlayerCandidate"),
    ("app.schemas.scouting", "TacticalEvaluation"),
    ("app.schemas.scouting", "MarketRiskAssessment"),
    ("app.schemas.scouting", "DirectorReview"),
    ("app.schemas.scouting", "RecommendedTarget"),
    ("app.schemas.scouting", "ScoutingReport"),
]


def create_checkpoint_serializer() -> JsonPlusSerializer:
    """Create a strict MsgPack serializer allowlisting xgScout's Pydantic v2 schemas."""
    return JsonPlusSerializer(allowed_msgpack_modules=CHECKPOINT_ALLOWED_TYPES)


def create_memory_checkpointer() -> InMemorySaver:
    """Create an `InMemorySaver` configured with xgScout's allowlisted schema serializer."""
    return InMemorySaver(serde=create_checkpoint_serializer())


class _LazyGeminiBackend:
    """Defer instantiating `GeminiCommitteeLLM` until the first actual node call.

    This allows `build_recruitment_graph()` to be compiled, inspected, and rendered as
    Mermaid diagrams at server startup or test discovery time even before `.env` is loaded.
    """

    def __init__(self) -> None:
        self._delegate: CommitteeLLMBackend | None = None

    def _get(self) -> CommitteeLLMBackend:
        if self._delegate is None:
            self._delegate = get_default_backend()
        return self._delegate

    def invoke_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
    ) -> SchemaT:
        return self._get().invoke_structured(schema, system_prompt, user_prompt)

    def run_tool_agent_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
        tools: list[BaseTool],
        max_tool_rounds: int = 2,
    ) -> tuple[SchemaT, list[str]]:
        return self._get().run_tool_agent_structured(
            schema=schema,
            system_prompt=system_prompt,
            user_prompt=user_prompt,
            tools=tools,
            max_tool_rounds=max_tool_rounds,
        )


def build_recruitment_graph(
    backend: CommitteeLLMBackend | None = None,
    checkpointer: BaseCheckpointSaver | None = None,
    fetch_live_feeds: bool = True,
    max_revisions: int = MAX_REVISIONS,
) -> CompiledStateGraph:
    """Assemble and compile the xgScout multi-agent LangGraph Recruitment Committee."""
    active_backend: CommitteeLLMBackend = backend or _LazyGeminiBackend()

    workflow = StateGraph(CommitteeState)

    workflow.add_node("brief_parser", make_brief_parser_node(active_backend))
    workflow.add_node("data_scout", make_data_scout_node(active_backend))
    workflow.add_node("tactical_analyst", make_tactical_analyst_node(active_backend))
    workflow.add_node(
        "market_scout",
        make_market_risk_scout_node(active_backend, fetch_live_feeds=fetch_live_feeds),
    )
    workflow.add_node(
        "sporting_director",
        make_sporting_director_critic_node(active_backend, max_revisions=max_revisions),
    )
    workflow.add_node("report_synthesizer", make_report_synthesizer_node(active_backend))

    # Sequential intake & quantitative shortlist
    workflow.add_edge(START, "brief_parser")
    workflow.add_edge("brief_parser", "data_scout")

    # Parallel specialist fan-out (both execute in the same LangGraph superstep)
    workflow.add_edge("data_scout", "tactical_analyst")
    workflow.add_edge("data_scout", "market_scout")

    # Separate fan-in edges so `sporting_director` joins parallel runs AND supports
    # single-specialist targeted revision loops without barrier deadlocks
    workflow.add_edge("tactical_analyst", "sporting_director")
    workflow.add_edge("market_scout", "sporting_director")

    # Sporting Director reflection gate (approve -> synthesize, reject -> cycle back)
    workflow.add_conditional_edges(
        "sporting_director",
        route_after_director_review,
        {
            "data_scout": "data_scout",
            "tactical_analyst": "tactical_analyst",
            "market_scout": "market_scout",
            "report_synthesizer": "report_synthesizer",
        },
    )

    workflow.add_edge("report_synthesizer", END)

    return workflow.compile(checkpointer=checkpointer)


def run_recruitment_committee(
    raw_request: str,
    *,
    backend: CommitteeLLMBackend | None = None,
    checkpointer: BaseCheckpointSaver | None = None,
    thread_id: str | None = None,
    save_to_memory: bool = True,
    fetch_live_feeds: bool = True,
    max_revisions: int = MAX_REVISIONS,
) -> CommitteeState:
    """Compile and execute a complete recruitment committee session for `raw_request`."""
    graph = build_recruitment_graph(
        backend=backend,
        checkpointer=checkpointer,
        fetch_live_feeds=fetch_live_feeds,
        max_revisions=max_revisions,
    )

    initial_state: CommitteeState = {
        "raw_request": raw_request,
        "save_to_memory": save_to_memory,
        "revision_count": 0,
        "activity_log": [],
        "errors": [],
    }

    config: dict[str, Any] = {}
    if checkpointer is not None:
        config["configurable"] = {"thread_id": thread_id or f"thread_{uuid.uuid4().hex[:8]}"}

    result = graph.invoke(initial_state, config=config if config else None)
    return result  # type: ignore[return-value]
