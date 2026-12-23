"""Gemini LLM adapter and ReAct tool-execution loop for the LangGraph committee.

Supports dependency injection via `CommitteeLLMBackend` so:
1. Production runs use `GeminiCommitteeLLM` (`ChatGoogleGenerativeAI` with `gemini-2.5-flash`).
2. Automated tests (`scripts/verify_module3.py`) can inject deterministic mock backends
   to verify cyclic reflection routing, parallel supersteps, and real DB/RAG/Live tool calls
   offline without requiring an API key in CI.
"""

from __future__ import annotations

import json
from typing import Any, Protocol, TypeVar

from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage, ToolMessage
from langchain_core.tools import BaseTool
from langchain_google_genai import ChatGoogleGenerativeAI
from pydantic import BaseModel

from app.config import settings

SchemaT = TypeVar("SchemaT", bound=BaseModel)


def has_gemini_api_key() -> bool:
    """Return True when a real non-placeholder GEMINI_API_KEY is configured."""
    key = (settings.gemini_api_key or "").strip()
    return bool(key) and key != "your_gemini_api_key_here"


class MissingGeminiAPIKeyError(RuntimeError):
    """Raised when attempting a live Gemini call without GEMINI_API_KEY configured."""


class CommitteeLLMBackend(Protocol):
    """Protocol implemented by live Gemini and deterministic test backends."""

    def invoke_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
    ) -> SchemaT:
        """Invoke the LLM and parse into a validated Pydantic `schema` instance."""
        ...

    def run_tool_agent_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
        tools: list[BaseTool],
        max_tool_rounds: int = 2,
    ) -> tuple[SchemaT, list[str]]:
        """Run a bounded ReAct tool-calling loop, then extract structured `schema` output."""
        ...


class GeminiCommitteeLLM:
    """Production Gemini backend powered by `langchain-google-genai`."""

    def __init__(
        self,
        model: str | None = None,
        api_key: str | None = None,
        temperature: float = 0.1,
    ) -> None:
        resolved_key = (api_key or settings.gemini_api_key or "").strip()
        if not resolved_key or resolved_key == "your_gemini_api_key_here":
            raise MissingGeminiAPIKeyError(
                "GEMINI_API_KEY is missing or still set to the placeholder. "
                "Copy `.env.example` to `.env` and add your free Google AI Studio key "
                "(https://aistudio.google.com/apikey)."
            )
        self.model_name = model or settings.gemini_model
        self.llm = ChatGoogleGenerativeAI(
            model=self.model_name,
            google_api_key=resolved_key,
            temperature=temperature,
        )

    def invoke_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
    ) -> SchemaT:
        structured_llm = self.llm.with_structured_output(schema)
        messages: list[BaseMessage] = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]
        result = structured_llm.invoke(messages)
        if isinstance(result, schema):
            return result
        return schema.model_validate(result)

    def run_tool_agent_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
        tools: list[BaseTool],
        max_tool_rounds: int = 2,
    ) -> tuple[SchemaT, list[str]]:
        """Execute up to `max_tool_rounds` of Gemini tool calls, then extract `schema`."""
        tool_map: dict[str, BaseTool] = {t.name: t for t in tools}
        llm_with_tools = self.llm.bind_tools(tools)

        messages: list[BaseMessage] = [
            SystemMessage(content=system_prompt),
            HumanMessage(content=user_prompt),
        ]
        tool_trace: list[str] = []

        for _ in range(max_tool_rounds):
            ai_msg = llm_with_tools.invoke(messages)
            messages.append(ai_msg)

            tool_calls = getattr(ai_msg, "tool_calls", None) or []
            if not tool_calls:
                break

            for tc in tool_calls:
                t_name = tc["name"]
                t_args: dict[str, Any] = tc.get("args") or {}
                t_id = tc.get("id") or t_name
                tool_fn = tool_map.get(t_name)

                if tool_fn is None:
                    obs: Any = {"error": f"Unknown tool '{t_name}'"}
                else:
                    try:
                        obs = tool_fn.invoke(t_args)
                    except Exception as exc:
                        obs = {"error": str(exc)}

                tool_trace.append(f"{t_name}({json.dumps(t_args, ensure_ascii=False)})")
                serialized = json.dumps(obs, ensure_ascii=False, default=str)
                messages.append(
                    ToolMessage(
                        content=serialized,
                        tool_call_id=t_id,
                        name=t_name,
                    )
                )

        # Final structured extraction pass over the accumulated ReAct transcript
        messages.append(
            HumanMessage(
                content=(
                    f"Now produce the final structured `{schema.__name__}` strictly grounded "
                    "in the tool outputs above."
                )
            )
        )
        structured_llm = self.llm.with_structured_output(schema)
        parsed = structured_llm.invoke(messages)
        if not isinstance(parsed, schema):
            parsed = schema.model_validate(parsed)
        return parsed, tool_trace


def get_default_backend() -> CommitteeLLMBackend:
    """Instantiate the default production Gemini LLM backend."""
    return GeminiCommitteeLLM()
