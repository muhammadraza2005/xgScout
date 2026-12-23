"""End-to-end ASGI verification suite for Module 4 (FastAPI + SSE + SQLite Checkpointing):

1. Boots FastAPI (`app/main.py`) with lifespan-managed WAL SQLite checkpointer.
2. Verifies `/api/v1/health`, `/api/v1/graph/mermaid`, `/api/v1/players/*` (including 404 typo
   suggestions & 422 SQL sort allowlist guard), and `/api/v1/knowledge/search`.
3. Verifies synchronous `POST /api/v1/scouting/run`.
4. Verifies live `POST /api/v1/scouting/stream` over HTTP Server-Sent Events (`text/event-stream`),
   confirming real-time `session_started`, `node_completed` (across parallel + reflection cycle
   nodes), `report_ready`, and `done` frames.
5. Shuts down Server Instance #1 completely, boots a brand-new Server Instance #2 against the
   same SQLite checkpoint file, and proves full LangGraph state & checkpoint history survive a
   server restart (`GET /api/v1/scouting/sessions` & `GET /api/v1/scouting/sessions/{thread_id}`).
6. Verifies session deletion and graceful `HTTP 503` when `GEMINI_API_KEY` is unconfigured.
"""

from __future__ import annotations

import asyncio
import json
import sys
import tempfile
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parents[1]
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

import httpx

from app.agents import has_gemini_api_key
from app.main import create_app
from scripts.verify_module3 import ReflectionTestLLMBackend


def _parse_sse_blocks(raw_text: str) -> list[dict[str, Any]]:
    """Parse raw `text/event-stream` text into structured `{id, event, data}` frames."""
    frames: list[dict[str, Any]] = []
    normalized = raw_text.replace("\r\n", "\n")
    for block in normalized.split("\n\n"):
        block = block.strip()
        if not block:
            continue
        event_name = "message"
        event_id = None
        data_lines: list[str] = []
        for line in block.splitlines():
            if line.startswith(":"):
                continue
            if line.startswith("id:"):
                event_id = line[3:].strip()
            elif line.startswith("event:"):
                event_name = line[6:].strip()
            elif line.startswith("data:"):
                data_lines.append(line[5:].strip())
        if data_lines:
            raw_data = "\n".join(data_lines)
            frames.append(
                {
                    "id": event_id,
                    "event": event_name,
                    "data": json.loads(raw_data),
                }
            )
    return frames


async def run_all_checks() -> None:
    with tempfile.TemporaryDirectory() as tmp_dir:
        cp_db = Path(tmp_dir) / "test_checkpoints.db"

        # ===================================================================
        # SERVER BOOT #1: REST, Sync Run & Live SSE Streaming
        # ===================================================================
        print("1) Booting FastAPI Server #1 and checking system & explorer routes...")
        app1 = create_app(
            llm_backend=ReflectionTestLLMBackend(always_reject=False),
            checkpoint_db_path=cp_db,
        )

        async with app1.router.lifespan_context(app1):
            transport = httpx.ASGITransport(app=app1)
            async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
                health = await client.get("/api/v1/health")
                assert health.status_code == 200, health.text
                h_json = health.json()
                assert h_json["status"] == "ok"
                assert h_json["sqlite_players_count"] > 2000
                assert h_json["chroma_playbook_chunks"] >= 16
                assert h_json["checkpoint_db_ready"] is True
                print(
                    f"   OK — /api/v1/health: {h_json['sqlite_players_count']:,} players, "
                    f"{h_json['chroma_playbook_chunks']} RAG chunks, checkpoint DB ready."
                )

                mermaid = await client.get("/api/v1/graph/mermaid")
                assert mermaid.status_code == 200
                assert len(mermaid.json()["nodes"]) == 6
                print("   OK — /api/v1/graph/mermaid returned all 6 compiled committee nodes.")

                # Players endpoints
                srch = await client.get(
                    "/api/v1/players/search",
                    params={
                        "sub_position": "CB",
                        "max_age": 23,
                        "max_market_value_eur_m": 25.0,
                        "preferred_foot": "left",
                        "limit": 3,
                    },
                )
                assert srch.status_code == 200 and srch.json()["count"] >= 1

                prof = await client.get("/api/v1/players/Lucas Beraldo")
                assert prof.status_code == 200 and prof.json()["player"]["squad"] == "Paris S-G"

                typo_404 = await client.get("/api/v1/players/Lamine Yamalll")
                assert typo_404.status_code == 404
                assert any("Lamine Yamal" in s for s in typo_404.json()["detail"]["suggestions"])

                bad_sort = await client.get("/api/v1/players/search", params={"sort_by": "DROP_TABLE"})
                assert bad_sort.status_code == 422

                cmp_resp = await client.post(
                    "/api/v1/players/compare",
                    json={"player_names": ["Lucas Beraldo", "El Chadaille Bitshiabu"]},
                )
                assert cmp_resp.status_code == 200 and len(cmp_resp.json()["players_compared"]) == 2
                print("   OK — /api/v1/players/* verified (search, profile, fuzzy 404, compare, 422 SQL guard).")

                # Knowledge RAG endpoint
                rag_resp = await client.get(
                    "/api/v1/knowledge/search",
                    params={"q": "high-line ball-playing center back progressive passes", "top_k": 3},
                )
                assert rag_resp.status_code == 200 and rag_resp.json()["chunks"][0]["source"] == "high_line_cb.md"
                print("   OK — /api/v1/knowledge/search returned high_line_cb.md benchmarks.")

                # Synchronous POST /api/v1/scouting/run
                print("\n2) Verifying synchronous POST /api/v1/scouting/run...")
                run_resp = await client.post(
                    "/api/v1/scouting/run",
                    json={
                        "brief": "Find an U23 left-footed ball-playing CB under €25M",
                        "thread_id": "thread_sync_01",
                        "save_to_memory": False,
                        "fetch_live_feeds": False,
                    },
                )
                assert run_resp.status_code == 200, run_resp.text
                run_data = run_resp.json()
                assert run_data["thread_id"] == "thread_sync_01"
                assert run_data["revision_count"] == 1
                assert len(run_data["report"]["recommendations"]) == 3
                print(
                    f"   OK — Sync run completed (thread='{run_data['thread_id']}', "
                    f"revisions={run_data['revision_count']}, #1={run_data['report']['recommendations'][0]['player_name']})."
                )

                # Reset mock backend call counter for fresh SSE streaming run
                app1.state.runtime.llm_backend.data_scout_calls = 0

                # Live SSE POST /api/v1/scouting/stream
                print("\n3) Verifying real-time SSE streaming POST /api/v1/scouting/stream...")
                async with client.stream(
                    "POST",
                    "/api/v1/scouting/stream",
                    json={
                        "brief": "Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M",
                        "thread_id": "thread_sse_02",
                        "save_to_memory": False,
                        "fetch_live_feeds": False,
                    },
                ) as sse_resp:
                    assert sse_resp.status_code == 200
                    assert "text/event-stream" in sse_resp.headers.get("content-type", "")
                    assert sse_resp.headers.get("x-thread-id") == "thread_sse_02"
                    chunks_raw = [chunk async for chunk in sse_resp.aiter_text()]

                frames = _parse_sse_blocks("".join(chunks_raw))
                event_types = [f["event"] for f in frames]
                assert event_types[0] == "session_started"
                assert "report_ready" in event_types
                assert event_types[-1] == "done"

                completed_nodes = [
                    f["data"]["node"] for f in frames if f["event"] == "node_completed"
                ]
                # Because of the 1-round reflection loop, data_scout & sporting_director run twice!
                assert completed_nodes.count("data_scout") == 2, f"Nodes seen: {completed_nodes}"
                assert completed_nodes.count("sporting_director") == 2
                assert "report_synthesizer" in completed_nodes
                print(
                    f"   OK — Streamed {len(frames)} live SSE frames across reflection cycle nodes: "
                    f"{' -> '.join(completed_nodes)}."
                )

        # ===================================================================
        # SERVER BOOT #2: Cross-Restart SQLite Checkpoint Persistence Proof
        # ===================================================================
        print("\n4) Shut down Server #1; booting fresh Server #2 to verify SQLite checkpoint persistence...")
        app2 = create_app(
            llm_backend=ReflectionTestLLMBackend(always_reject=False),
            checkpoint_db_path=cp_db,
        )
        async with app2.router.lifespan_context(app2):
            transport2 = httpx.ASGITransport(app=app2)
            async with httpx.AsyncClient(transport=transport2, base_url="http://testserver") as client2:
                sessions_resp = await client2.get("/api/v1/scouting/sessions")
                assert sessions_resp.status_code == 200
                sessions = sessions_resp.json()
                assert len(sessions) == 2
                print(f"   OK — Restored {len(sessions)} persisted sessions after simulated server restart.")

                detail_resp = await client2.get("/api/v1/scouting/sessions/thread_sse_02")
                assert detail_resp.status_code == 200, detail_resp.text
                detail = detail_resp.json()
                assert detail["session"]["status"] == "completed"
                assert detail["checkpoint_steps"] >= 6
                assert detail["final_report"]["recommendations"][0]["player_name"] == "Lucas Beraldo"
                print(
                    f"   OK — Restored full LangGraph state for 'thread_sse_02' from SqliteSaver "
                    f"({detail['checkpoint_steps']} superstep checkpoints intact)."
                )

                del_resp = await client2.delete("/api/v1/scouting/sessions/thread_sync_01")
                assert del_resp.status_code == 200 and del_resp.json()["deleted"] is True
                gone_resp = await client2.get("/api/v1/scouting/sessions/thread_sync_01")
                assert gone_resp.status_code == 404
                print("   OK — Session deletion cleaned up metadata & SQLite checkpoints.")

        # ===================================================================
        # SERVER BOOT #3: Graceful 503 Check Without Injected Backend
        # ===================================================================
        print("\n5) Verifying API key guard on uninjected production server instance...")
        if not has_gemini_api_key():
            app3 = create_app(llm_backend=None, checkpoint_db_path=cp_db)
            async with app3.router.lifespan_context(app3):
                transport3 = httpx.ASGITransport(app=app3)
                async with httpx.AsyncClient(transport=transport3, base_url="http://testserver") as client3:
                    no_key_resp = await client3.post(
                        "/api/v1/scouting/run",
                        json={"brief": "Find an U23 ball-playing CB under €25M"},
                    )
                    assert no_key_resp.status_code == 503
                    assert no_key_resp.json()["error"] == "gemini_api_key_missing"
            print("   OK — Unconfigured GEMINI_API_KEY cleanly returned HTTP 503 with setup instructions.")
        else:
            print("   OK — Real GEMINI_API_KEY is configured in `.env`.")


if __name__ == "__main__":
    asyncio.run(run_all_checks())
    print("\nAll Module 4 FastAPI, SSE streaming, and SQLite checkpoint tests verified end-to-end!")
