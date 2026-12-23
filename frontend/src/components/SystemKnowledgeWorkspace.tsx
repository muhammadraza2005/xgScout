"use client";

import { useEffect, useState } from "react";
import { ArrowDown, Code2, RotateCcw, Search } from "lucide-react";
import { getGraphMermaid, getHealth, searchKnowledge } from "@/lib/api";
import type { HealthResponse, KnowledgeChunk } from "@/lib/types";
import {
  AnalystReactionStrip,
  HalftoneFloor,
  ReelHeadline,
} from "./ReelPrimitives";

/**
 * Render Markdown bold (`**text**`) cleanly without raw asterisks.
 */
function renderCleanChunkLines(raw: string) {
  return raw.split("\n").map((line, lineIdx) => {
    const trimmed = line.trim();
    if (!trimmed) return null;
    const parts = trimmed.split(/(\*\*[^*]+\*\*)/g);
    return (
      <div key={lineIdx} className="leading-5">
        {parts.map((part, pIdx) => {
          if (part.startsWith("**") && part.endsWith("**")) {
            return (
              <strong key={pIdx} className="font-medium text-ink">
                {part.slice(2, -2)}
              </strong>
            );
          }
          return <span key={pIdx}>{part}</span>;
        })}
      </div>
    );
  });
}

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
  const [showRawMermaid, setShowRawMermaid] = useState(false);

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
          <span className="whitespace-nowrap font-mono text-xs text-ink-muted">
            11 MCP tools registered
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* ChromaDB Semantic RAG Explorer */}
        <div className="space-y-6 xl:col-span-7">
          <div className="rounded-2xl border border-line bg-paper-sheet p-6 shadow-sheet">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                runRagSearch(query);
              }}
              className="flex flex-col gap-2.5 sm:flex-row"
            >
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search tactical benchmarks or pressing rules"
                className="h-10 min-w-0 flex-1 rounded-lg border border-line-strong bg-paper px-3.5 text-[14px] text-ink placeholder-ink-muted focus:border-teal focus:outline-none"
              />
              <button
                type="submit"
                className="inline-flex h-10 shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg border-2 border-ink bg-teal px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-gold active:scale-[0.98]"
              >
                <Search className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
                <span>Search</span>
              </button>
            </form>

            <div className="mt-5 space-y-3">
              {chunks.map((c) => (
                <div
                  key={c.chunk_id}
                  className="rounded-xl border border-line bg-paper p-4"
                >
                  {/* Clean top metadata row (zero orphaned middot across wrapped lines) */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="rounded border border-line-strong bg-paper-sheet px-2 py-0.5 font-mono text-xs text-ink-soft">
                      {c.source}
                    </span>
                    <span className="shrink-0 whitespace-nowrap rounded border border-gold bg-gold-soft px-2 py-0.5 font-mono text-xs font-medium text-ink tabular-nums">
                      sim {c.similarity_score.toFixed(3)}
                    </span>
                  </div>

                  <h3 className="mt-2 border-b border-line pb-2 text-[14px] font-medium text-ink">
                    {c.section}
                  </h3>

                  <div className="mt-2.5 space-y-1 text-[13px] text-ink-soft">
                    {renderCleanChunkLines(c.content)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Diagnostics & Visual LangGraph Flowchart */}
        <div className="space-y-6 xl:col-span-5">
          {health && (
            <div className="grid grid-cols-2 gap-4">
              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
                <HalftoneFloor tone="teal" heightClass="h-3.5" />
                <div className="relative z-10 text-xs text-ink-muted">
                  SQLite players
                </div>
                <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                  {health.sqlite_players_count.toLocaleString()}
                </div>
                <div className="relative z-10 mt-2 text-xs text-ink-soft">
                  96 European squads
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
                <HalftoneFloor tone="gold" heightClass="h-3.5" />
                <div className="relative z-10 text-xs text-ink-muted">
                  Playbook vectors
                </div>
                <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                  {health.chroma_playbook_chunks}
                </div>
                <div className="relative z-10 mt-2 text-xs text-ink-soft">
                  6 role & matchday files
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
                <HalftoneFloor tone="teal" heightClass="h-3.5" />
                <div className="relative z-10 text-xs text-ink-muted">
                  Saved reports
                </div>
                <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                  {health.chroma_saved_reports}
                </div>
                <div className="relative z-10 mt-2 text-xs text-ink-soft">
                  Episodic memory
                </div>
              </div>

              <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
                <HalftoneFloor
                  tone={health.gemini_api_key_configured ? "teal" : "coral"}
                  heightClass="h-3.5"
                />
                <div className="relative z-10 text-xs text-ink-muted">
                  LLM engine
                </div>
                <div className="relative z-10 mt-2 font-display text-lg leading-none text-ink">
                  {health.gemini_api_key_configured ? "READY" : "SET .ENV"}
                </div>
                <div className="relative z-10 mt-2 truncate font-mono text-xs text-ink-soft">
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

          {/* Visual LangGraph Topology Diagram (never clips horizontally!) */}
          <div className="rounded-2xl border-2 border-gold bg-paper-sheet p-6 shadow-sheet">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-base font-medium text-ink">
                Compiled LangGraph topology
              </h2>
              <div className="flex items-center gap-2">
                <span className="shrink-0 whitespace-nowrap rounded border border-line bg-paper px-2 py-0.5 font-mono text-xs text-ink-muted tabular-nums">
                  {mermaid?.nodes.length ?? 6} nodes
                </span>
                {mermaid && (
                  <button
                    type="button"
                    onClick={() => setShowRawMermaid((v) => !v)}
                    className="inline-flex items-center gap-1 rounded border border-line-strong bg-paper px-2 py-0.5 font-mono text-xs text-ink-soft hover:text-ink"
                  >
                    <Code2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span>{showRawMermaid ? "Diagram" : "Mermaid"}</span>
                  </button>
                )}
              </div>
            </div>

            {!showRawMermaid ? (
              <div className="mt-4 space-y-2 rounded-xl border border-line bg-paper p-4">
                {/* Node 1 */}
                <div className="rounded-lg border border-gold bg-paper-sheet px-3.5 py-2.5 text-center">
                  <div className="font-mono text-[11px] text-ink-muted">
                    01 · Intake
                  </div>
                  <div className="text-xs font-medium text-ink">
                    brief_parser
                  </div>
                </div>
                <div className="flex justify-center text-ink-muted">
                  <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                </div>

                {/* Node 2 */}
                <div className="rounded-lg border-2 border-teal bg-paper-sheet px-3.5 py-2.5 text-center">
                  <div className="font-mono text-[11px] text-teal-dark">
                    02 · ReAct SQLite + Hydration
                  </div>
                  <div className="text-xs font-medium text-ink">data_scout</div>
                </div>
                <div className="flex justify-center text-ink-muted">
                  <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                </div>

                {/* Parallel Superstep Nodes 3a & 3b */}
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <div className="rounded-lg border border-gold bg-paper-sheet px-3 py-2.5 text-center">
                    <div className="font-mono text-[11px] text-ink-muted">
                      03a · Parallel RAG
                    </div>
                    <div className="text-xs font-medium text-ink">
                      tactical_analyst
                    </div>
                  </div>
                  <div className="rounded-lg border border-gold bg-paper-sheet px-3 py-2.5 text-center">
                    <div className="font-mono text-[11px] text-ink-muted">
                      03b · Parallel Live
                    </div>
                    <div className="text-xs font-medium text-ink">
                      market_scout
                    </div>
                  </div>
                </div>
                <div className="flex justify-center text-ink-muted">
                  <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                </div>

                {/* Node 4 Reflection Critic */}
                <div className="rounded-lg border border-coral bg-coral-soft/60 px-3.5 py-2.5 text-center">
                  <div className="flex items-center justify-center gap-1.5 font-mono text-[11px] text-coral-dark">
                    <RotateCcw className="h-3 w-3" strokeWidth={1.6} />
                    <span>04 · Critic loop (max 2 revisions → data_scout)</span>
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-ink">
                    sporting_director
                  </div>
                </div>
                <div className="flex justify-center text-ink-muted">
                  <ArrowDown className="h-4 w-4" strokeWidth={1.5} />
                </div>

                {/* Node 5 Synthesizer */}
                <div className="rounded-lg border-2 border-gold bg-paper-sheet px-3.5 py-2.5 text-center">
                  <div className="font-mono text-[11px] text-ink-muted">
                    05 · Dossier + ChromaDB Memory
                  </div>
                  <div className="text-xs font-medium text-ink">
                    report_synthesizer
                  </div>
                </div>
              </div>
            ) : (
              mermaid && (
                <pre className="mt-4 max-h-72 w-full overflow-auto rounded-xl border border-line bg-paper p-3.5 font-mono text-[11px] leading-5 whitespace-pre text-ink">
                  {mermaid.mermaid}
                </pre>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
