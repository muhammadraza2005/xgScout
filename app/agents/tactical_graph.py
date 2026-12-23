"""V2 Multi-Agent LangGraph Workflow: Matchday Opposition Tactical Briefing.

Graph Topology:
    START
      │
      ▼
  opposition_data_analyst  (Deterministic SQLite squad profile, core XI, hubs & triggers)
      │
      ├───────────────────────────────┐
      ▼                               ▼
tactical_rag_strategist    opposition_availability_scout
(ChromaDB matchday RAG)    (Live FPL flags + Google News team news)
      │                               │
      └───────────────┬───────────────┘
                      ▼
          head_analyst_synthesizer
                      │
                      ▼
                     END
"""

from __future__ import annotations

import json
import operator
from typing import Annotated, Any, TypedDict

from langgraph.graph import END, START, StateGraph
from langgraph.graph.state import CompiledStateGraph

from app.agents.graph import _LazyGeminiBackend
from app.agents.llm import CommitteeLLMBackend
from app.schemas.tactical import (
    MatchdayStrategySynthesis,
    MatchdayTacticalBriefing,
)
from app.tools.live_tools import check_fpl_availability, search_player_news
from app.tools.rag_tools import search_tactical_knowledge
from app.tools.sql_tools import get_squad_tactical_profile

MATCHDAY_SYNTHESIZER_PROMPT = """You are the Head Opposition Analyst preparing a Premier League / Champions League level Matchday Tactical Briefing for xgScout.
Ground every single tactical principle, key threat neutralization plan, and vulnerability exploitation mechanism strictly in the provided SQLite squad statistics, ChromaDB tactical playbook chunks, and live availability news.

Strict Rules:
1. NEVER invent players who are not listed in the opposition SQLite squad profile.
2. Reference exact SQLite per-90 and percentage numbers in `evidence_metrics` and `statistical_evidence` (e.g., '5.87 PrgP/90, 94.4% pass completion').
3. Incorporate any live FPL injury/doubtful statuses or recent news headlines into `availability_note` without fabricating injuries.
4. Tailor `in_possession_plan`, `out_of_possession_pressing`, and `transition_guardrails` specifically to our target formation (`our_formation`) and optional coaching focus."""


class TacticalBriefingState(TypedDict, total=False):
    """Shared graph state for the V2 Matchday Opposition Tactical Briefing workflow."""

    opponent_squad: str
    our_squad: str | None
    our_formation: str
    tactical_focus: str | None

    opponent_profile: dict[str, Any]
    our_profile: dict[str, Any] | None
    rag_blueprints: list[dict[str, Any]]
    live_team_news: list[dict[str, Any]]

    final_briefing: MatchdayTacticalBriefing
    activity_log: Annotated[list[str], operator.add]
    errors: Annotated[list[str], operator.add]


def build_tactical_briefing_graph(
    backend: CommitteeLLMBackend | None = None,
    fetch_live_feeds: bool = True,
) -> CompiledStateGraph:
    """Assemble and compile the 4-node parallel Matchday Tactical Briefing graph."""
    active_backend: CommitteeLLMBackend = backend or _LazyGeminiBackend()

    def opposition_data_analyst(state: TacticalBriefingState) -> dict[str, Any]:
        opp_query = state["opponent_squad"]
        opp_prof = get_squad_tactical_profile(opp_query)
        if not opp_prof.get("found"):
            suggestions = ", ".join(opp_prof.get("suggestions") or [])
            raise ValueError(
                f"Opponent squad '{opp_query}' not found in scouting.db. "
                + (f"Did you mean: {suggestions}?" if suggestions else "")
            )

        our_prof: dict[str, Any] | None = None
        if state.get("our_squad"):
            candidate_our = get_squad_tactical_profile(str(state["our_squad"]))
            if candidate_our.get("found"):
                our_prof = candidate_our

        tags = ", ".join(opp_prof["tactical_style_tags"])
        return {
            "opponent_squad": opp_prof["squad"],
            "opponent_profile": opp_prof,
            "our_profile": our_prof,
            "activity_log": [
                f"[Opposition Data Analyst] Profiled {opp_prof['squad']} ({opp_prof['league']}) "
                f"— style: {tags}."
            ],
        }

    def tactical_rag_strategist(state: TacticalBriefingState) -> dict[str, Any]:
        opp_prof = state["opponent_profile"]
        tags = " ".join(opp_prof.get("tactical_style_tags") or [])
        focus = state.get("tactical_focus") or ""
        query = f"matchday counter plan pressing transition breakdown {tags} {focus}".strip()

        chunks = search_tactical_knowledge(
            query=query,
            top_k=4,
            include_past_reports=False,
        )
        sources = sorted({str(c.get("source")) for c in chunks})
        return {
            "rag_blueprints": chunks,
            "activity_log": [
                f"[Tactical RAG Strategist] Retrieved {len(chunks)} matchday blueprint chunks "
                f"({', '.join(sources)})."
            ],
        }

    def opposition_availability_scout(state: TacticalBriefingState) -> dict[str, Any]:
        opp_prof = state["opponent_profile"]
        squad_name = str(opp_prof["squad"])
        league = str(opp_prof["league"])

        key_names: list[str] = []
        for group_key in ("top_goal_threats", "top_progression_hubs", "top_chance_creators"):
            for p in opp_prof.get(group_key) or []:
                pname = str(p["player_name"])
                if pname not in key_names:
                    key_names.append(pname)
                if len(key_names) >= 4:
                    break
            if len(key_names) >= 4:
                break

        live_signals: list[dict[str, Any]] = []
        if fetch_live_feeds:
            if league == "Premier League":
                for pname in key_names:
                    fpl = check_fpl_availability(pname)
                    if fpl.get("found"):
                        live_signals.append(
                            {
                                "type": "fpl_status",
                                "player_name": pname,
                                "status": fpl.get("status_label"),
                                "chance_next_round": fpl.get("chance_of_playing_next_round"),
                                "news": fpl.get("news") or "Available",
                            }
                        )

            squad_news = search_player_news(
                squad_name,
                topic="injury OR lineup OR team news",
                max_results=4,
            )
            for art in squad_news:
                live_signals.append(
                    {
                        "type": "news_headline",
                        "title": art.get("title"),
                        "source": art.get("source") or art.get("provider"),
                        "published_at": art.get("published_at"),
                        "url": art.get("url"),
                    }
                )

        return {
            "live_team_news": live_signals,
            "activity_log": [
                f"[Opposition Availability Scout] Collected {len(live_signals)} live availability & team-news signals for {squad_name}."
            ],
        }

    def head_analyst_synthesizer(state: TacticalBriefingState) -> dict[str, Any]:
        opp_prof = state["opponent_profile"]
        our_prof = state.get("our_profile")
        our_formation = state.get("our_formation") or "4-3-3"
        tactical_focus = state.get("tactical_focus")
        rag_chunks = state.get("rag_blueprints") or []
        live_news = state.get("live_team_news") or []

        formatted_rag = "\n\n---\n\n".join(
            f"[{c.get('source')} | {c.get('section')}]\n{c.get('content')}"
            for c in rag_chunks
        )
        our_context = (
            f"Our Club: {our_prof['squad']} ({our_prof['league']}) | Averages: {json.dumps(our_prof['outfield_averages'])}"
            if our_prof
            else "Our Club: Generic tactical setup"
        )

        user_prompt = (
            f"Matchup Preparation:\n"
            f"- Opponent: {opp_prof['squad']} ({opp_prof['league']})\n"
            f"- {our_context}\n"
            f"- Our Target Formation: {our_formation}\n"
            f"- Coaching Tactical Focus: {tactical_focus or 'Balanced game plan'}\n\n"
            f"Opponent SQLite Statistical Profile:\n"
            f"{json.dumps(opp_prof, ensure_ascii=False, indent=2)}\n\n"
            f"Retrieved ChromaDB Matchday Blueprints:\n{formatted_rag}\n\n"
            f"Live FPL & Team News Signals:\n"
            f"{json.dumps(live_news, ensure_ascii=False, indent=2)}\n\n"
            "Synthesize a complete, actionable `MatchdayStrategySynthesis`."
        )

        synthesis = active_backend.invoke_structured(
            schema=MatchdayStrategySynthesis,
            system_prompt=MATCHDAY_SYNTHESIZER_PROMPT,
            user_prompt=user_prompt,
        )

        briefing = MatchdayTacticalBriefing(
            opponent_squad=opp_prof["squad"],
            opponent_league=opp_prof["league"],
            our_squad=our_prof["squad"] if our_prof else state.get("our_squad"),
            our_formation=our_formation,
            tactical_focus=tactical_focus,
            tactical_style_tags=opp_prof["tactical_style_tags"],
            squad_averages=opp_prof["outfield_averages"],
            opponent_style_summary=synthesis.opponent_style_summary,
            recommended_approach=synthesis.recommended_approach,
            in_possession_plan=synthesis.in_possession_plan,
            out_of_possession_pressing=synthesis.out_of_possession_pressing,
            transition_guardrails=synthesis.transition_guardrails,
            key_threats=synthesis.key_threats,
            vulnerabilities=synthesis.vulnerabilities,
            live_team_news=live_news,
        )

        return {
            "final_briefing": briefing,
            "activity_log": [
                f"[Head Tactical Analyst] Compiled Matchday Tactical Briefing vs {opp_prof['squad']} "
                f"({len(briefing.key_threats)} key threats, {len(briefing.vulnerabilities)} vulnerabilities)."
            ],
        }

    workflow = StateGraph(TacticalBriefingState)
    workflow.add_node("opposition_data_analyst", opposition_data_analyst)
    workflow.add_node("tactical_rag_strategist", tactical_rag_strategist)
    workflow.add_node("opposition_availability_scout", opposition_availability_scout)
    workflow.add_node("head_analyst_synthesizer", head_analyst_synthesizer)

    workflow.add_edge(START, "opposition_data_analyst")
    workflow.add_edge("opposition_data_analyst", "tactical_rag_strategist")
    workflow.add_edge("opposition_data_analyst", "opposition_availability_scout")
    workflow.add_edge("tactical_rag_strategist", "head_analyst_synthesizer")
    workflow.add_edge("opposition_availability_scout", "head_analyst_synthesizer")
    workflow.add_edge("head_analyst_synthesizer", END)

    return workflow.compile()
