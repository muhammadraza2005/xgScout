# xgScout

**xgScout** is a multi-agent **AI Football Scouting & Recruitment Committee** (with planned **Matchday Tactical Briefing** support), built with **LangGraph**, **Gemini**, **MCP (Model Context Protocol)**, **ChromaDB (RAG)**, **SQLite**, and **FastAPI**.

## Architecture Overview

xgScout uses **Polyglot Persistence** and **Hybrid Agentic Retrieval** so every agent uses the right tool for its job:

- **Quantitative Stats (SQLite):** Top-5 European League player metrics (FBref 2024/25) joined with Transfermarkt open market valuations, contract dates, preferred foot, height, and granular sub-positions.
- **Tactical Knowledge & Memory (ChromaDB / RAG):** Curated tactical role playbooks in `knowledge_base/` plus saved past scouting reports.
- **Live World Context (Zero-Paywall APIs):** Official FPL public API (Premier League availability/injuries) + Google News RSS (with `ddgs` Yahoo fallback) for real-time transfer and injury news.

## Project Roadmap

- [x] **Module 1:** Project setup, ETL pipeline (`scripts/build_db.py`), local SQLite scouting DB, starter tactical playbooks, and live source verification (`scripts/verify_setup.py`).
- [ ] **Module 2:** Typed Pydantic schemas, SQL/RAG/Live tools, and MCP Server.
- [ ] **Module 3:** Multi-agent LangGraph Recruitment Committee (Data Scout, Tactical Fit Analyst, Market & Risk Scout, Sporting Director critic loop).
- [ ] **Module 4:** FastAPI backend with SSE live streaming and SQLite checkpoint persistence.
- [ ] **Module 5:** Matchday Tactical Briefing workflow + Next.js/React frontend.

## Quickstart (Module 1)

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

# 5. Verify SQLite, FPL Public API, and live news search
python scripts/verify_setup.py
```
