"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Clock,
  FileText,
  Play,
  ShieldAlert,
  Square,
  Trash2,
} from "lucide-react";
import {
  ApiError,
  deleteScoutingSession,
  getScoutingSessionDetail,
  listScoutingSessions,
  streamSSEPost,
} from "@/lib/api";
import type {
  RecommendedTarget,
  SSEEventPayload,
  ScoutingReport,
  SessionSummary,
} from "@/lib/types";
import { AgentStreamPanel, type StepDefinition } from "./AgentStreamPanel";
import { MetricComparisonChart } from "./MetricComparisonChart";

const COMMITTEE_STEPS: StepDefinition[] = [
  { id: "brief_parser", label: "Brief intake", roleTag: "01 INTAKE" },
  { id: "data_scout", label: "Data scout", roleTag: "02 SQLITE" },
  { id: "tactical_analyst", label: "Tactical fit", roleTag: "03 RAG" },
  { id: "market_scout", label: "Market & risk", roleTag: "04 LIVE" },
  { id: "sporting_director", label: "Director gate", roleTag: "05 CRITIC" },
  { id: "report_synthesizer", label: "Final dossier", roleTag: "06 SYNTH" },
];

const PRESET_BRIEFS = [
  "Find 3 U23 left-footed ball-playing CBs for a high-line 4-3-3 under €25M",
  "Find 3 press-resistant U24 defensive midfielders (#6 pivot) with >= 900 minutes under €35M",
  "Find 3 U22 inside forwards with high non-penalty xG and progressive carries under €30M",
  "Find 3 technical inverted fullbacks (LB or RB) under age 25 for a possession system under €25M",
];

export function RecruitmentWorkspace() {
  const [briefInput, setBriefInput] = useState(PRESET_BRIEFS[0]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const [revisionCount, setRevisionCount] = useState(0);
  const [activeThreadId, setActiveThreadId] = useState<string | null>(null);
  const [report, setReport] = useState<ScoutingReport | null>(null);
  const [sessions, setSessions] = useState<SessionSummary[]>([]);

  const abortRef = useRef<AbortController | null>(null);

  const refreshSessions = useCallback(async () => {
    try {
      const data = await listScoutingSessions();
      setSessions(data);
    } catch {
      // Backend may be offline initially
    }
  }, []);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  const handleStartStream = async () => {
    if (!briefInput.trim() || isStreaming) return;
    setErrorBanner(null);
    setCompletedNodes([]);
    setLogs([]);
    setRevisionCount(0);
    setReport(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamSSEPost(
        "/scouting/stream",
        {
          brief: briefInput.trim(),
          save_to_memory: true,
          fetch_live_feeds: true,
        },
        (evt: SSEEventPayload) => {
          if (evt.thread_id) {
            setActiveThreadId(evt.thread_id);
          }
          if (evt.logs && evt.logs.length > 0) {
            setLogs((prev) => [...prev, ...evt.logs]);
          }
          if (evt.event === "node_completed" && evt.node) {
            setCompletedNodes((prev) => [...prev, evt.node as string]);
            if (typeof evt.data.revision_count === "number") {
              setRevisionCount(evt.data.revision_count);
            }
          }
          if (evt.event === "report_ready" && evt.data.report) {
            const finalRep = evt.data.report as ScoutingReport;
            setReport(finalRep);
            setRevisionCount(finalRep.revision_count);
          }
          if (evt.event === "error") {
            setErrorBanner(evt.errors.join("; ") || "Stream encountered an error");
          }
        },
        controller.signal
      );
      await refreshSessions();
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        if (err instanceof ApiError && err.status === 503) {
          setErrorBanner(
            "GEMINI_API_KEY is not configured in .env yet. Add your Google AI Studio key to .env and restart FastAPI (you can already use Player Explorer, 96-Club Snapshots, and Tactical RAG search offline)."
          );
        } else {
          setErrorBanner((err as Error).message || "Unable to connect to FastAPI server");
        }
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
  };

  const handleSelectSession = async (threadId: string) => {
    setErrorBanner(null);
    try {
      const detail = await getScoutingSessionDetail(threadId);
      setActiveThreadId(threadId);
      setBriefInput(detail.session.raw_request);
      setLogs(detail.activity_log);
      setRevisionCount(detail.session.revision_count);
      if (detail.final_report) {
        setReport(detail.final_report);
        setCompletedNodes(COMMITTEE_STEPS.map((s) => s.id));
      }
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const handleDeleteSession = async (threadId: string) => {
    try {
      await deleteScoutingSession(threadId);
      if (activeThreadId === threadId) {
        setActiveThreadId(null);
        setReport(null);
        setLogs([]);
        setCompletedNodes([]);
      }
      await refreshSessions();
    } catch (err) {
      setErrorBanner((err as Error).message);
    }
  };

  const chartSeries = (report?.recommendations || []).map((rec) => ({
    playerName: rec.player_name,
    squad: rec.squad,
    metrics: {
      prog_passes_p90: rec.candidate_data.key_metrics.prog_passes_p90 ?? null,
      prog_carries_p90: rec.candidate_data.key_metrics.prog_carries_p90 ?? null,
      pass_cmp_pct: rec.candidate_data.key_metrics.pass_cmp_pct ?? null,
      tkl_int_p90: rec.candidate_data.key_metrics.tkl_int_p90 ?? null,
      npxg_p90: rec.candidate_data.key_metrics.npxg_p90 ?? null,
      sca_p90: rec.candidate_data.key_metrics.sca_p90 ?? null,
      market_value_eur_m: rec.market_value_eur_m,
    },
  }));

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
      {/* Main Column */}
      <div className="space-y-6 xl:col-span-9">
        <div className="rounded-xl border border-line bg-card p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                Recruitment committee brief
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Describe role, tactical system, age ceiling, preferred foot, and budget in EUR millions
              </p>
            </div>
            <span className="rounded bg-burnt-subtle px-2 py-0.5 font-mono text-xs font-medium text-burnt">
              LangGraph + SSE
            </span>
          </div>

          <div className="mt-4">
            <textarea
              rows={3}
              value={briefInput}
              onChange={(e) => setBriefInput(e.target.value)}
              placeholder="Find 3 U23 left-footed ball-playing CBs for a high-line 4-3-3 under €25M"
              className="w-full rounded-lg border border-line-strong bg-canvas px-3.5 py-2.5 text-sm text-ink placeholder-ink-muted focus:border-burnt focus:outline-none"
            />
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            {PRESET_BRIEFS.map((preset, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setBriefInput(preset)}
                className="rounded-lg border border-line bg-panel px-2.5 py-1.5 text-left text-xs text-ink-secondary transition-colors hover:border-burnt/40 hover:bg-burnt-subtle hover:text-ink"
              >
                {preset}
              </button>
            ))}
          </div>

          <div className="mt-5 flex items-center gap-3">
            {!isStreaming ? (
              <button
                type="button"
                onClick={handleStartStream}
                className="inline-flex items-center gap-2 rounded-lg bg-burnt px-4 py-2 text-sm font-medium text-[#FCFBF7] transition-colors hover:bg-burnt-mid"
              >
                <Play className="h-4 w-4" strokeWidth={1.75} />
                Convene committee
              </button>
            ) : (
              <button
                type="button"
                onClick={handleStopStream}
                className="inline-flex items-center gap-2 rounded-lg border border-line-strong bg-panel px-4 py-2 text-sm font-medium text-ink transition-colors hover:bg-elevated"
              >
                <Square className="h-4 w-4 text-red-700" strokeWidth={1.75} />
                Stop stream
              </button>
            )}
          </div>

          {errorBanner && (
            <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-burnt/30 bg-burnt-subtle px-3.5 py-3 text-xs leading-relaxed text-ink">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-burnt" strokeWidth={1.75} />
              <span>{errorBanner}</span>
            </div>
          )}
        </div>

        <AgentStreamPanel
          title="Committee deliberation pipeline"
          steps={COMMITTEE_STEPS}
          completedNodes={completedNodes}
          isStreaming={isStreaming}
          revisionCount={revisionCount}
          logs={logs}
          threadId={activeThreadId}
        />

        {report && (
          <div className="space-y-6">
            {/* Executive Summary */}
            <div className="rounded-xl border border-line bg-card p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
                <div>
                  <span className="font-mono text-xs font-medium text-burnt">
                    {report.brief.sub_position || report.brief.position || "Target dossier"}
                  </span>
                  <h3 className="mt-1 text-xl font-semibold text-ink">
                    {report.brief.target_role}
                  </h3>
                </div>
                <div className="flex items-center gap-4 font-mono text-xs text-ink-muted tabular-nums">
                  <span>Targets: {report.recommendations.length}</span>
                  <span>Revisions: {report.revision_count}</span>
                </div>
              </div>

              <p className="mt-4 text-sm leading-relaxed text-ink-secondary">
                {report.executive_summary}
              </p>

              {report.rejected_or_flagged_notes.length > 0 && (
                <div className="mt-4 rounded-lg border border-line bg-panel p-3.5">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                    <ShieldAlert className="h-4 w-4 text-burnt" strokeWidth={1.6} />
                    Sporting director audit notes
                  </div>
                  <ul className="mt-2 space-y-1 text-xs text-ink-secondary">
                    {report.rejected_or_flagged_notes.map((note, idx) => (
                      <li key={idx}>• {note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            {/* Visual Per-90 Metric Comparison Chart */}
            <MetricComparisonChart
              title="Shortlist quantitative comparison"
              subtitle="Verified 2024/25 Top-5 European League SQLite metrics and Transfermarkt valuations"
              players={chartSeries}
              metrics={[
                { key: "prog_passes_p90", label: "Progressive passes / 90" },
                { key: "prog_carries_p90", label: "Progressive carries / 90" },
                { key: "pass_cmp_pct", label: "Pass completion", unit: "%" },
                { key: "tkl_int_p90", label: "Tackles + interceptions / 90" },
                { key: "npxg_p90", label: "Non-penalty xG / 90" },
                { key: "sca_p90", label: "Shot-creating actions / 90" },
                {
                  key: "market_value_eur_m",
                  label: "Market value",
                  unit: "M €",
                  lowerIsBetter: true,
                },
              ]}
            />

            {/* Ranked Candidate Dossier Cards */}
            <div className="space-y-4">
              {report.recommendations.map((rec: RecommendedTarget) => (
                <div
                  key={rec.player_name}
                  className="rounded-xl border border-line bg-card p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                    <div>
                      <div className="flex items-center gap-2.5">
                        <span className="rounded bg-burnt px-2 py-0.5 font-mono text-xs font-medium text-[#FCFBF7] tabular-nums">
                          #{rec.rank}
                        </span>
                        <h4 className="text-base font-semibold text-ink">
                          {rec.player_name}
                        </h4>
                        <span className="text-xs text-ink-muted">
                          {rec.squad} · {rec.league}
                        </span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-xs text-ink-muted tabular-nums">
                        <span>Age {rec.age ?? "—"}</span>
                        <span>Foot: {rec.candidate_data.foot || "—"}</span>
                        <span>{rec.candidate_data.minutes} mins</span>
                        <span>
                          Value:{" "}
                          {rec.market_value_eur_m !== null
                            ? `€${rec.market_value_eur_m}M`
                            : "N/A"}
                        </span>
                        <span>
                          Contract: {rec.market_risk.contract_expiration_date || "N/A"}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span className="rounded border border-burnt/30 bg-burnt-subtle px-2.5 py-1 text-xs font-medium text-burnt">
                        {rec.recommendation_tier}
                      </span>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-lg font-semibold text-ink">
                          {rec.overall_score.toFixed(1)}
                        </div>
                        <div className="text-[11px] text-ink-muted">Overall / 10</div>
                      </div>
                    </div>
                  </div>

                  <p className="mt-4 text-sm leading-relaxed text-ink">
                    {rec.executive_verdict}
                  </p>

                  <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                    <div className="rounded-lg border border-line bg-panel p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">
                          Tactical fit analyst (RAG)
                        </span>
                        <span className="font-mono font-semibold text-burnt tabular-nums">
                          {rec.tactical_evaluation.tactical_fit_score.toFixed(1)} / 10
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {rec.tactical_evaluation.system_fit_summary}
                      </p>
                      {rec.tactical_evaluation.benchmark_alignment.length > 0 && (
                        <ul className="mt-2.5 space-y-1 font-mono text-[11px] text-ink">
                          {rec.tactical_evaluation.benchmark_alignment.slice(0, 3).map((b, i) => (
                            <li key={i}>• {b}</li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <div className="rounded-lg border border-line bg-panel p-4">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-ink">
                          Market, contract & live risk
                        </span>
                        <span className="font-mono font-medium text-ink-secondary tabular-nums">
                          Value {rec.market_risk.value_for_money_score.toFixed(1)}/10 · Risk:{" "}
                          {rec.market_risk.risk_level}
                        </span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                        {rec.market_risk.risk_summary}
                      </p>
                      <div className="mt-2.5 font-mono text-[11px] text-ink-muted">
                        Status: {rec.market_risk.availability_status} · Leverage:{" "}
                        {rec.market_risk.contract_leverage}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Persisted SQLite Checkpoints Sidebar */}
      <div className="xl:col-span-3">
        <div className="rounded-xl border border-line bg-card p-5">
          <div className="flex items-center justify-between border-b border-line pb-3">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-burnt" strokeWidth={1.6} />
              <h3 className="text-sm font-semibold text-ink">Saved sessions</h3>
            </div>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              {sessions.length}
            </span>
          </div>

          {sessions.length === 0 ? (
            <p className="mt-4 text-xs leading-relaxed text-ink-muted">
              Completed committee sessions persist in SQLite checkpoints and appear here across restarts
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {sessions.map((s) => {
                const isSelected = activeThreadId === s.thread_id;
                return (
                  <div
                    key={s.thread_id}
                    className={`group rounded-lg border p-3 transition-colors ${
                      isSelected
                        ? "border-burnt bg-burnt-subtle"
                        : "border-line bg-panel hover:border-line-strong"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleSelectSession(s.thread_id)}
                        className="flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
                          <FileText className="h-3.5 w-3.5 shrink-0 text-burnt" strokeWidth={1.6} />
                          <span className="line-clamp-1">
                            {s.target_role || s.raw_request}
                          </span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[11px] text-ink-secondary">
                          {s.raw_request}
                        </p>
                      </button>

                      <button
                        type="button"
                        aria-label="Delete session"
                        onClick={() => handleDeleteSession(s.thread_id)}
                        className="rounded p-1 text-ink-muted transition-colors hover:bg-card hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.6} />
                      </button>
                    </div>

                    <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-ink-muted tabular-nums">
                      <span className="font-medium text-burnt">
                        {s.top_recommendation || s.status}
                      </span>
                      <span>rev {s.revision_count}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
