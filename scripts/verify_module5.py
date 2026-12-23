"""End-to-end backend verification suite for Module 5 (V2 Matchday Tactical Briefing):

1. Verifies 96-club SQLite `GET /api/v1/tactical/squads` and alias resolution (`PSG` -> `Paris S-G`).
2. Verifies deterministic SQLite squad profile `GET /api/v1/tactical/squads/PSG` (core XI,
   tactical style tags, goal threats, progression hubs, and pressing triggers).
3. Verifies ChromaDB auto-indexing of all 6 playbooks (24 chunks including matchday playbooks).
4. Verifies `POST /api/v1/tactical/briefing/run` and live SSE `POST /api/v1/tactical/briefing/stream`
   across all 4 parallel Matchday Tactical Briefing nodes (`opposition_data_analyst` ->
   parallel `tactical_rag_strategist` & `opposition_availability_scout` -> `head_analyst_synthesizer`).
"""

from __future__ import annotations

import asyncio
import sys
import tempfile
from pathlib import Path
from typing import TypeVar

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import httpx
from langchain_core.tools import BaseTool
from pydantic import BaseModel

from app.main import create_app
from app.schemas.tactical import (
    KeyThreatNeutralization,
    MatchdayStrategySynthesis,
    OpponentVulnerability,
)
from scripts.verify_module4 import _parse_sse_blocks

SchemaT = TypeVar("SchemaT", bound=BaseModel)


class MatchdayTestLLMBackend:
    """Deterministic test backend synthesizing grounded matchday plans from real SQLite/RAG prompts."""

    def invoke_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
    ) -> SchemaT:
        if schema is MatchdayStrategySynthesis:
            assert "Paris S-G" in user_prompt, "Expected real Paris S-G SQLite profile in prompt"
            return MatchdayStrategySynthesis(
                opponent_style_summary=(
                    "Paris S-G operate a high-possession, high-progression 4-3-3 led by Vitinha and "
                    "Lucas Beraldo in first-phase build-up with explosive wide 1v1 ball carriers."
                ),
                recommended_approach=(
                    "Deploy a compact 4-3-3 mid-block with curved striker pressing runs screening central "
                    "progression hubs, then counter vertically into wide fullback channels within 6 seconds."
                ),
                in_possession_plan=[
                    "Target early diagonal switches behind advancing fullbacks immediately after ball recovery.",
                    "Use quick third-man combinations in the half-spaces rather than slow central carries.",
                ],
                out_of_possession_pressing=[
                    "Use #9 curved press to split center-backs while #10 shadows the single pivot.",
                    "Trigger touchline traps when play is forced wide onto weaker-foot build-up outlets.",
                ],
                transition_guardrails=[
                    "Keep a 3-2 rest-defense structure at all times to deny wide 1v1 counter lanes.",
                ],
                key_threats=[
                    KeyThreatNeutralization(
                        player_name="Ousmane Dembélé",
                        sub_position="Right Winger",
                        threat_category="Primary Goal & Creation Threat",
                        evidence_metrics="High npxG/90 and SCA/90 output across Ligue 1 minutes",
                        availability_note="Active (live feeds checked)",
                        neutralization_plan="Double up with LB + LCM stagger to deny inside half-space cuts.",
                    ),
                    KeyThreatNeutralization(
                        player_name="Lucas Beraldo",
                        sub_position="Centre-Back",
                        threat_category="Build-Up Progression Hub",
                        evidence_metrics="5.87 PrgP/90 at 94.4% pass completion",
                        availability_note="Active",
                        neutralization_plan="Angle RW pressing shadow to block vertical left-half-space passing lane.",
                    ),
                ],
                vulnerabilities=[
                    OpponentVulnerability(
                        zone_or_phase="High Defensive Line & Wide Fullback Space",
                        statistical_evidence="High-line possession profile leaves space behind advancing fullbacks",
                        exploitation_plan="Release inside forwards early on first-time vertical passes after turnovers.",
                    )
                ],
            )  # type: ignore[return-value]
        raise TypeError(f"Unexpected schema: {schema}")

    def run_tool_agent_structured(
        self,
        schema: type[SchemaT],
        system_prompt: str,
        user_prompt: str,
        tools: list[BaseTool],
        max_tool_rounds: int = 2,
    ) -> tuple[SchemaT, list[str]]:
        raise NotImplementedError


async def verify_module5_backend() -> None:
    with tempfile.TemporaryDirectory() as tmp_dir:
        cp_db = Path(tmp_dir) / "m5_checkpoints.db"
        app = create_app(
            llm_backend=MatchdayTestLLMBackend(),
            checkpoint_db_path=cp_db,
        )

        async with app.router.lifespan_context(app):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
                print("1) Checking ChromaDB 6-playbook auto-index & 96-club squad directory...")
                health = await client.get("/api/v1/health")
                assert health.status_code == 200
                assert health.json()["chroma_playbook_chunks"] == 24, health.json()
                print("   OK — All 6 playbooks (24 contextual chunks) indexed in ChromaDB.")

                squads_resp = await client.get("/api/v1/tactical/squads")
                assert squads_resp.status_code == 200
                assert squads_resp.json()["count"] == 96
                print("   OK — /api/v1/tactical/squads returned all 96 Top-5 European League clubs.")

                print("\n2) Checking deterministic SQLite squad profile & alias resolution ('PSG' -> 'Paris S-G')...")
                psg_resp = await client.get("/api/v1/tactical/squads/PSG")
                assert psg_resp.status_code == 200, psg_resp.text
                psg = psg_resp.json()
                assert psg["squad"] == "Paris S-G"
                assert psg["league"] == "Ligue 1"
                assert len(psg["core_xi"]) == 11
                assert len(psg["top_goal_threats"]) == 3
                print(
                    f"   OK — Profiled {psg['squad']} ({psg['league']}): "
                    f"tags={psg['tactical_style_tags']}, avg Cmp%={psg['outfield_averages']['pass_cmp_pct']}%."
                )

                print("\n3) Verifying synchronous POST /api/v1/tactical/briefing/run...")
                run_resp = await client.post(
                    "/api/v1/tactical/briefing/run",
                    json={
                        "opponent_squad": "PSG",
                        "our_squad": "Arsenal",
                        "our_formation": "4-3-3",
                        "tactical_focus": "Press build-up hubs and attack wide channels",
                        "fetch_live_feeds": False,
                    },
                )
                assert run_resp.status_code == 200, run_resp.text
                run_json = run_resp.json()
                assert run_json["briefing"]["opponent_squad"] == "Paris S-G"
                assert run_json["briefing"]["our_squad"] == "Arsenal"
                assert len(run_json["briefing"]["key_threats"]) == 2
                print("   OK — Sync Matchday Tactical Briefing compiled vs Paris S-G.")

                print("\n4) Verifying live SSE POST /api/v1/tactical/briefing/stream...")
                async with client.stream(
                    "POST",
                    "/api/v1/tactical/briefing/stream",
                    json={
                        "opponent_squad": "PSG",
                        "our_formation": "4-2-3-1",
                        "fetch_live_feeds": False,
                    },
                ) as sse_resp:
                    assert sse_resp.status_code == 200
                    assert "text/event-stream" in sse_resp.headers.get("content-type", "")
                    raw_chunks = [c async for c in sse_resp.aiter_text()]

                frames = _parse_sse_blocks("".join(raw_chunks))
                events = [f["event"] for f in frames]
                assert events[0] == "session_started"
                assert "briefing_ready" in events
                assert events[-1] == "done"

                nodes = [f["data"]["node"] for f in frames if f["event"] == "node_completed"]
                for expected_node in (
                    "opposition_data_analyst",
                    "tactical_rag_strategist",
                    "opposition_availability_scout",
                    "head_analyst_synthesizer",
                ):
                    assert expected_node in nodes, f"Missing node {expected_node} in {nodes}"
                print(f"   OK — Streamed {len(frames)} live SSE frames across nodes: {' -> '.join(nodes)}.")


if __name__ == "__main__":
    asyncio.run(verify_module5_backend())
    print("\nAll Module 5 Matchday Tactical Briefing backend checks passed!")
