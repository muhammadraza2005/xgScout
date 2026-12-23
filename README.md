# xgScout

**xgScout** is a multi-agent **AI Football Scouting & Recruitment Committee** (with planned **Matchday Tactical Briefing** support), built with **LangGraph**, **Gemini**, **MCP (Model Context Protocol)**, **ChromaDB (RAG)**, **SQLite**, and **FastAPI**.

## Architecture Overview

xgScout uses **Polyglot Persistence** and **Hybrid Agentic Retrieval** so every agent uses the right tool for its job:

- **Quantitative Stats (SQLite):** Top-5 European League player metrics (FBref 2024/25) joined with Transfermarkt open market valuations, contract dates, preferred foot, height, and granular sub-positions.
- **Tactical Knowledge & Memory (ChromaDB / RAG):** Curated tactical role playbooks in `knowledge_base/` plus saved past scouting reports.
- **Live World Context (Zero-Paywall APIs):** Official FPL public API (Premier League availability/injuries) + Google News RSS (with `ddgs` Yahoo fallback) for real-time transfer and injury news.

## Project Roadmap

- [x] **Module 1:** Project setup, ETL pipeline (`scripts/build_db.py`), local SQLite scouting DB, starter tactical playbooks, and live source verification (`scripts/verify_setup.py`).
- [x] **Module 2:** Typed Pydantic schemas (`app/schemas/`), SQL/RAG/Live tools (`app/tools/`), ChromaDB vector indexing, and MCP Server (`app/tools/mcp_server.py`).
- [x] **Module 3:** Multi-agent LangGraph Recruitment Committee (`app/agents/` — Brief Parser, ReAct Data Scout, parallel Tactical Fit Analyst & Market/Risk Scout, Sporting Director reflection loop, and Report Synthesizer).
- [x] **Module 4:** FastAPI backend (`app/main.py`, `app/api/`, `app/persistence/`) with non-blocking SSE live streaming (`POST /api/v1/scouting/stream`) and WAL-mode SQLite checkpoint persistence (`data/checkpoints.db`).
- [ ] **Module 5:** Matchday Tactical Briefing workflow + Next.js/React frontend.

## Quickstart (Modules 1–4)

```bash
# 1. Create and activate virtual environment
python -m venv .venv
.\.venv\Scripts\activate  # Windows

# 2. Install dependencies
pip install -r requirements.txt

# 3. Configure environment
copy .env.example .env
# Add your free GEMINI_API_KEY from https://aistudio.google.com/apikey

# 4. Build the local SQLite scouting database (auto-downloads open datasets)
python scripts/build_db.py

# 5. Run verification suites for Modules 1, 2, 3, and 4
python scripts/verify_setup.py
python scripts/verify_module2.py
python scripts/verify_module3.py
python scripts/verify_module4.py

# 6. Start the FastAPI backend server (Swagger UI at http://127.0.0.1:8000/docs)
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# 7. (Optional) Run CLI scouting runner or standalone MCP server
python scripts/run_scouting.py "Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M"
python -m app.tools.mcp_server
```
