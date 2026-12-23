"use client";

import { useEffect, useState } from "react";
import { BookOpen, Database, Search } from "lucide-react";
import { getGraphMermaid, getHealth, searchKnowledge } from "@/lib/api";
import type { HealthResponse, KnowledgeChunk } from "@/lib/types";

export function SystemKnowledgeWorkspace() {
  const [query, setQuery] = useState(
    "progressive passing benchmarks and red flags for high-line center back"
  );
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [mermaid, setMermaid] = useState<{ nodes: string[]; mermaid: string } | null>(
    null
  );

  const runRagSearch = async (q: string) => {
    if (!q.trim()) return;
    try {
      const res = await searchKnowledge(q.trim(), 5);
      setChunks(res.chunks);
    } catch {
      setChunks([]);
    }
  };

  useEffect(() => {
    getHealth().then(setHealth).catch(() => {});
    getGraphMermaid().then(setMermaid).catch(() => {});
    runRagSearch(query);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* ChromaDB Semantic RAG Explorer */}
      <div className="space-y-6 lg:col-span-7">
        <div className="rounded-xl border border-white/[0.08] bg-card p-6">
          <div className="flex items-center gap-2">
            <BookOpen className="h-4 w-4 text-slate-400" strokeWidth={1.5} />
            <h2 className="text-lg font-medium text-slate-100">
              Tactical RAG & episodic memory search
            </h2>
          </div>
          <p className="mt-1 text-sm text-slate-400">
            Query ChromaDB local ONNX embeddings (all-MiniLM-L6-v2, 384-dim cosine similarity) over tactical playbooks and past committee reports
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              runRagSearch(query);
            }}
            className="mt-4 flex gap-2"
          >
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="flex-1 rounded-lg border border-white/[0.1] bg-canvas px-3.5 py-2 text-sm text-slate-100 focus:border-turf focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-2 rounded-lg bg-slate-100 px-4 py-2 text-sm font-medium text-canvas transition-colors hover:bg-white"
            >
              <Search className="h-4 w-4" strokeWidth={1.5} />
              Search
            </button>
          </form>

          <div className="mt-5 space-y-3">
            {chunks.map((c) => (
              <div
                key={c.chunk_id}
                className="rounded-lg border border-white/[0.06] bg-panel p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-elevated px-2 py-0.5 font-mono text-[11px] text-slate-300">
                      {c.source}
                    </span>
                    <span className="text-xs font-medium text-slate-200">
                      {c.section}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-turf tabular-nums">
                    sim {c.similarity_score.toFixed(3)}
                  </span>
                </div>
                <pre className="mt-2.5 whitespace-pre-wrap font-sans text-xs leading-relaxed text-slate-300">
                  {c.content}
                </pre>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Polyglot Storage Diagnostics & Compiled LangGraph Topology */}
      <div className="space-y-6 lg:col-span-5">
        <div className="rounded-xl border border-white/[0.08] bg-card p-6">
          <div className="flex items-center gap-2">
            <Database className="h-4 w-4 text-slate-400" strokeWidth={1.5} />
            <h3 className="text-base font-medium text-slate-100">
              Polyglot backend diagnostics
            </h3>
          </div>

          {health ? (
            <div className="mt-4 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-white/[0.06] bg-panel p-3.5">
                <div className="text-xs text-slate-400">SQLite players</div>
                <div className="mt-1 font-mono text-xl font-medium text-slate-100 tabular-nums">
                  {health.sqlite_players_count.toLocaleString()}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-panel p-3.5">
                <div className="text-xs text-slate-400">ChromaDB chunks</div>
                <div className="mt-1 font-mono text-xl font-medium text-slate-100 tabular-nums">
                  {health.chroma_playbook_chunks}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-panel p-3.5">
                <div className="text-xs text-slate-400">Episodic reports</div>
                <div className="mt-1 font-mono text-xl font-medium text-slate-100 tabular-nums">
                  {health.chroma_saved_reports}
                </div>
              </div>
              <div className="rounded-lg border border-white/[0.06] bg-panel p-3.5">
                <div className="text-xs text-slate-400">Gemini LLM status</div>
                <div className="mt-1 font-mono text-sm font-medium text-slate-100">
                  {health.gemini_api_key_configured ? health.gemini_model : "Key missing (.env)"}
                </div>
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs text-slate-500">
              Start FastAPI on port 8000 to view live telemetry
            </p>
          )}
        </div>

        {mermaid && (
          <div className="rounded-xl border border-white/[0.08] bg-card p-6">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-medium text-slate-100">
                Compiled LangGraph topology
              </h3>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {mermaid.nodes.length} nodes
              </span>
            </div>
            <pre className="mt-3 overflow-x-auto rounded-lg border border-white/[0.06] bg-canvas p-3.5 font-mono text-[11px] leading-relaxed text-slate-300">
              {mermaid.mermaid}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
}
