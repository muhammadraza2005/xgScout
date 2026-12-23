"""ChromaDB Vector RAG tools for tactical playbooks and institutional scouting memory.

Design highlights:
- Uses ChromaDB `PersistentClient` on disk (`data/chroma`) with cosine similarity space.
- Uses local ONNX `DefaultEmbeddingFunction` (`all-MiniLM-L6-v2`, 384-dim) by default so
  vector indexing & search run offline in milliseconds without burning Gemini API quota.
- Implements Markdown-aware section chunking with Contextual Header Injection: every section
  chunk carries its parent tactical role title so isolated chunks never lose domain context.
- Separates static domain playbooks (`tactical_playbooks`) from dynamic saved reports
  (`scouting_memory`) so re-indexing playbooks never deletes historical committee reports.
"""

from __future__ import annotations

import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import chromadb
from chromadb.utils import embedding_functions

from app.config import settings
from app.schemas.scouting import KnowledgeChunk

PLAYBOOKS_COLLECTION = "tactical_playbooks"
MEMORY_COLLECTION = "scouting_memory"

_EMBEDDING_FN: embedding_functions.EmbeddingFunction | None = None


def _get_embedding_function() -> embedding_functions.EmbeddingFunction:
    global _EMBEDDING_FN
    if _EMBEDDING_FN is None:
        _EMBEDDING_FN = embedding_functions.DefaultEmbeddingFunction()
    return _EMBEDDING_FN


def _get_chroma_client(chroma_path: Path | None = None) -> chromadb.ClientAPI:
    target = chroma_path or settings.chroma_db_path
    target.mkdir(parents=True, exist_ok=True)
    return chromadb.PersistentClient(path=str(target))


def _slugify(text: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", text.lower()).strip("_")
    return slug or "section"


def chunk_markdown_playbook(file_path: Path) -> list[dict[str, Any]]:
    """Split a tactical playbook Markdown file by `## ` headers with contextual role prefix."""
    raw_text = file_path.read_text(encoding="utf-8").strip()
    if not raw_text:
        return []

    lines = raw_text.splitlines()
    role_title = file_path.stem.replace("_", " ").title()
    for line in lines:
        if line.startswith("# "):
            role_title = line.lstrip("# ").replace("Tactical Role Playbook:", "").strip()
            break

    sections: list[tuple[str, list[str]]] = []
    current_section = "Overview"
    current_lines: list[str] = []

    for line in lines:
        if line.startswith("# "):
            continue
        if line.startswith("## "):
            if current_lines:
                sections.append((current_section, current_lines))
            current_section = line.lstrip("# ").strip()
            current_lines = []
        else:
            current_lines.append(line)

    if current_lines:
        sections.append((current_section, current_lines))

    chunks: list[dict[str, Any]] = []
    for section_name, body_lines in sections:
        body = "\n".join(body_lines).strip()
        if not body:
            continue
        contextual_text = (
            f"Tactical Role: {role_title}\n"
            f"Section: {section_name}\n"
            f"{body}"
        )
        chunk_id = f"{file_path.stem}::{_slugify(section_name)}"
        chunks.append(
            {
                "id": chunk_id,
                "document": contextual_text,
                "metadata": {
                    "source": file_path.name,
                    "doc_type": "playbook",
                    "role_title": role_title,
                    "section": section_name,
                },
            }
        )
    return chunks


def index_knowledge_base(
    reset: bool = False,
    kb_dir: Path | None = None,
    chroma_path: Path | None = None,
) -> dict[str, Any]:
    """Chunk and index all Markdown tactical playbooks in `knowledge_base/` into ChromaDB."""
    source_dir = kb_dir or settings.knowledge_base_dir
    if not source_dir.exists():
        raise FileNotFoundError(f"Knowledge base directory not found: '{source_dir}'")

    client = _get_chroma_client(chroma_path)
    ef = _get_embedding_function()

    if reset:
        try:
            client.delete_collection(PLAYBOOKS_COLLECTION)
        except Exception:
            pass

    collection = client.get_or_create_collection(
        name=PLAYBOOKS_COLLECTION,
        embedding_function=ef,
        metadata={"hnsw:space": "cosine"},
    )

    md_files = sorted(source_dir.glob("*.md"))
    all_chunks: list[dict[str, Any]] = []
    for md_file in md_files:
        all_chunks.extend(chunk_markdown_playbook(md_file))

    if all_chunks:
        collection.upsert(
            ids=[c["id"] for c in all_chunks],
            documents=[c["document"] for c in all_chunks],
            metadatas=[c["metadata"] for c in all_chunks],
        )

    return {
        "collection": PLAYBOOKS_COLLECTION,
        "files_indexed": [f.name for f in md_files],
        "chunks_upserted": len(all_chunks),
        "total_chunks_in_collection": collection.count(),
    }


