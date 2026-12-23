"""Node 1: Parse raw natural-language scouting query into a typed `ScoutingBrief`."""

from __future__ import annotations

from typing import Any, Callable

from app.agents.llm import CommitteeLLMBackend
from app.agents.prompts import BRIEF_PARSER_SYSTEM_PROMPT
from app.agents.state import CommitteeState
from app.schemas.scouting import ScoutingBrief


def make_brief_parser_node(
    backend: CommitteeLLMBackend,
) -> Callable[[CommitteeState], dict[str, Any]]:
    """Create the LangGraph intake node that structures the user's scouting request."""

    def brief_parser_node(state: CommitteeState) -> dict[str, Any]:
        raw_request = (state.get("raw_request") or "").strip()
        if not raw_request:
            raise ValueError("CommitteeState.raw_request cannot be empty.")

        user_prompt = f"User Scouting Request:\n{raw_request}"
        brief = backend.invoke_structured(
            schema=ScoutingBrief,
            system_prompt=BRIEF_PARSER_SYSTEM_PROMPT,
            user_prompt=user_prompt,
        )
        # Guarantee original verbatim request is preserved
        brief = brief.model_copy(update={"raw_request": raw_request})

        budget_str = (
            f"<= €{brief.max_market_value_eur_m}M"
            if brief.max_market_value_eur_m is not None
            else "uncapped"
        )
        age_str = f"U{brief.max_age}" if brief.max_age is not None else "any age"
        pos_str = brief.sub_position or brief.position or "any position"

        return {
            "brief": brief,
            "revision_count": state.get("revision_count", 0),
            "activity_log": [
                f"[Brief Parser] Structured brief -> role='{brief.target_role}' "
                f"({pos_str}, {age_str}, min_mins={brief.min_minutes}, "
                f"budget={budget_str}, foot={brief.preferred_foot or 'any'}, "
                f"shortlist={brief.shortlist_size})."
            ],
        }

    return brief_parser_node
