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
- [x] **Module 5:** V2 Matchday Opposition Tactical Briefing workflow (`app/agents/tactical_graph.py`, `app/api/routes/tactical.py`) + Next.js 15 / TypeScript / Tailwind tactical console (`frontend/`).

## Full-Stack Quickstart (Modules 1–5)

```bash
# 1. Create and activate Python virtual environment
python -m venv .venv
.\.venv\Scripts\activate  # Windows

# 2. Install Python backend dependencies
pip install -r requirements.txt

# 3. Configure environment
copy .env.example .env
# Add your free GEMINI_API_KEY from https://aistudio.google.com/apikey

# 4. Build the local SQLite scouting database (2,707 players across 96 Top-5-League clubs)
python scripts/build_db.py

# 5. Run end-to-end backend verification suites (Modules 1–5)
python scripts/verify_setup.py
python scripts/verify_module2.py
python scripts/verify_module3.py
python scripts/verify_module4.py
python scripts/verify_module5.py

# 6. Terminal 1 — Start the FastAPI backend (Swagger UI at http://127.0.0.1:8000/docs)
uvicorn app.main:app --reload --host 127.0.0.1 --port 8000

# 7. Terminal 2 — Start the Next.js Tactical Console (http://localhost:3000)
cd frontend
npm install
npm run dev

# 8. (Optional) Run CLI scouting runner or standalone MCP server (11 football tools)
python scripts/run_scouting.py "Find an U23 left-footed ball-playing CB for a high-line 4-3-3 under €25M"
python -m app.tools.mcp_server
```
