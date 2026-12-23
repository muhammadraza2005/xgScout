"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { getGraphMermaid, getHealth, searchKnowledge } from "@/lib/api";
import type { HealthResponse, KnowledgeChunk } from "@/lib/types";

export function SystemKnowledgeWorkspace() {
  const [query, setQuery] = useState(
    "progressive passing benchmarks and red flags for high-line center back"
  );
  const [chunks, setChunks] = useState<KnowledgeChunk[]>([]);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [mermaid, setMermaid] = useState<{
    nodes: string[];
    mermaid: string;
  } | null>(null);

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
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="font-mono text-xs text-ink-muted">
            04 · Knowledge & topology
          </div>
          <h1 className="mt-1 text-[28px] font-medium leading-[1.15] text-ink">
            Tactical playbooks & graph architecture
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">
            Search ChromaDB local ONNX vector chunks (384-dim cosine similarity) and inspect the compiled LangGraph state machine
          </p>
        </div>
        <span className="font-mono text-xs text-ink-muted">
          11 MCP tools registered
        </span>
      </header>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-xl border border-line bg-card p-6 shadow-card">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runRagSearch(query);
              }}
              className="flex gap-2.5"
            >
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tactical benchmarks or pressing rules"
                className="h-10 flex-1 rounded-lg border border-line-strong bg-canvas px-3.5 text-[14px] text-ink placeholder-ink-muted focus:border-ember focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-ember px-4 text-[14px] font-medium text-[#FDFBF7] transition-[background-color,transform] duration-150 ease-out hover:bg-ember-hover active:scale-[0.98]"
              >
                <Search className="h-4 w-4" strokeWidth={1.5} />
                Search
              </button>
            </form>

            <div className="mt-5 space-y-3">
              {chunks.map((c) => (
                <div
                  key={c.chunk_id}
                  className="rounded-lg border border-line bg-canvas p-4"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-2">
                    <div className="flex items-baseline gap-2">
                      <span className="text-[13px] font-medium text-ink">
                        {c.section}
                      </span>
                      <span className="font-mono text-xs text-ink-muted">
                        · {c.source}
                      </span>
                    </div>
                    <span className="font-mono text-xs text-ember tabular-nums">
                      {c.similarity_score.toFixed(3)}
                    </span>
                  </div>
                  <pre className="mt-2.5 whitespace-pre-wrap font-sans text-[13px] leading-5 text-ink-secondary">
                    {c.content}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="space-y-6 lg:col-span-5">
          {health && (
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-xl border border-line bg-card p-5 shadow-card">
                <div className="text-xs text-ink-muted">SQLite players</div>
                <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ink tabular-nums">
                  {health.sqlite_players_count.toLocaleString()}
                </div>
                <div className="mt-2 text-xs text-ink-secondary">
                  96 European squads
                </div>
              </div>

              <div className="rounded-xl border border-line bg-card p-5 shadow-card">
                <div className="text-xs text-ink-muted">Playbook vectors</div>
                <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ink tabular-nums">
                  {health.chroma_playbook_chunks}
                </div>
                <div className="mt-2 text-xs text-ink-secondary">
                  6 role & matchday files
                </div>
              </div>

              <div className="rounded-xl border border-line bg-card p-5 shadow-card">
                <div className="text-xs text-ink-muted">Saved reports</div>
                <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ink tabular-nums">
                  {health.chroma_saved_reports}
                </div>
                <div className="mt-2 text-xs text-ink-secondary">
                  Episodic memory
                </div>
              </div>

              <div className="rounded-xl border border-line bg-card p-5 shadow-card">
                <div className="text-xs text-ink-muted">LLM engine</div>
                <div className="mt-2 font-mono text-base font-medium leading-none text-ember">
                  {health.gemini_api_key_configured ? "Ready" : "Set .env"}
                </div>
                <div className="mt-2 font-mono text-xs text-ink-secondary">
                  {health.gemini_model}
                </div>
              </div>
            </div>
          )}

          {mermaid && (
            <div className="rounded-xl border border-line bg-card p-6 shadow-card">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-medium text-ink">
                  Compiled LangGraph topology
                </h2>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {mermaid.nodes.length} nodes
                </span>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-lg border border-line bg-canvas p-4 font-mono text-xs leading-5 text-ink-secondary">
                {mermaid.mermaid}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
