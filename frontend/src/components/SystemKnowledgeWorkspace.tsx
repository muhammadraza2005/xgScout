"use client";

import { useEffect, useState } from "react";
import { Search } from "lucide-react";
import { getGraphMermaid, getHealth, searchKnowledge } from "@/lib/api";
import type { HealthResponse, KnowledgeChunk } from "@/lib/types";
import {
  AnalystReactionStrip,
  HalftoneFloor,
  ReelHeadline,
} from "./ReelPrimitives";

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
      <ReelHeadline
        kicker="04 · Vector memory & MCP"
        thinLead="Query tactical playbooks and inspect the graph"
        keyword="ENGINE"
        subtitle="Search ChromaDB local ONNX vector chunks (384-dim cosine similarity) and verify the compiled LangGraph committee topology"
        rightMeta={
          <span className="font-mono text-xs text-ink-muted">
            11 MCP tools registered
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <div className="rounded-2xl border border-line bg-paper-sheet p-6 shadow-sheet">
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
                className="h-10 flex-1 rounded-lg border border-line-strong bg-paper px-3.5 text-[14px] text-ink placeholder-ink-muted focus:border-teal focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 items-center gap-2 rounded-lg border-2 border-ink bg-teal px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-gold active:scale-[0.98]"
              >
                <Search className="h-4 w-4 text-ink" strokeWidth={1.75} />
                Search
              </button>
            </form>

            <div className="mt-5 space-y-3">
              {chunks.map((c) => (
                <div
                  key={c.chunk_id}
                  className="rounded-xl border border-line bg-paper p-4"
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
                    <span className="rounded border border-gold bg-gold-soft px-2 py-0.5 font-mono text-xs font-medium text-ink tabular-nums">
                      sim {c.similarity_score.toFixed(3)}
                    </span>
                  </div>
                  <pre className="mt-2.5 whitespace-pre-wrap font-sans text-[13px] leading-5 text-ink-soft">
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
              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
                <HalftoneFloor tone="teal" heightClass="h-8" />
                <div className="relative z-10 text-xs text-ink-muted">
                  SQLite players
                </div>
                <div className="relative z-10 mt-2 font-display text-[28px] leading-none text-ink tabular-nums">
                  {health.sqlite_players_count.toLocaleString()}
                </div>
                <div className="relative z-10 mt-2 text-xs text-ink-soft">
                  96 European squads
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
                <HalftoneFloor tone="gold" heightClass="h-8" />
                <div className="relative z-10 text-xs text-ink-muted">
                  Playbook vectors
                </div>
                <div className="relative z-10 mt-2 font-display text-[28px] leading-none text-ink tabular-nums">
                  {health.chroma_playbook_chunks}
                </div>
                <div className="relative z-10 mt-2 text-xs text-ink-soft">
                  6 role & matchday files
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
                <HalftoneFloor tone="teal" heightClass="h-8" />
                <div className="relative z-10 text-xs text-ink-muted">
                  Saved reports
                </div>
                <div className="relative z-10 mt-2 font-display text-[28px] leading-none text-ink tabular-nums">
                  {health.chroma_saved_reports}
                </div>
                <div className="relative z-10 mt-2 text-xs text-ink-soft">
                  Episodic memory
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
                <HalftoneFloor
                  tone={health.gemini_api_key_configured ? "teal" : "coral"}
                  heightClass="h-8"
                />
                <div className="relative z-10 text-xs text-ink-muted">
                  LLM engine
                </div>
                <div className="relative z-10 mt-2 font-display text-lg leading-none text-ink">
                  {health.gemini_api_key_configured ? "READY" : "SET .ENV"}
                </div>
                <div className="relative z-10 mt-2 font-mono text-xs text-ink-soft">
                  {health.gemini_model}
                </div>
              </div>
            </div>
          )}

          <AnalystReactionStrip
            label="POLYGLOT"
            verdictTitle="Deterministic SQL + ChromaDB ONNX + Live Feeds"
            notes={[
              "Exact numerical filters execute in SQLite B-Tree indexes with zero LLM hallucination",
              "Local 384-dim MiniLM ONNX embeddings run offline in ~5ms without burning Gemini quota",
            ]}
          />

          {mermaid && (
            <div className="rounded-2xl border-2 border-gold bg-paper-sheet p-6 shadow-sheet">
              <div className="flex items-baseline justify-between">
                <h2 className="text-base font-medium text-ink">
                  Compiled LangGraph topology
                </h2>
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {mermaid.nodes.length} nodes
                </span>
              </div>
              <pre className="mt-3 overflow-x-auto rounded-xl border border-line bg-paper p-4 font-mono text-xs leading-5 text-ink">
                {mermaid.mermaid}
              </pre>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
