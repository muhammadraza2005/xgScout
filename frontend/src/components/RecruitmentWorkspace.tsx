"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertCircle, FileText, Play, Square, Trash2 } from "lucide-react";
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
  { id: "brief_parser", label: "Brief intake", roleTag: "01 · Intake" },
  { id: "data_scout", label: "Data scout", roleTag: "02 · SQLite" },
  { id: "tactical_analyst", label: "Tactical fit", roleTag: "03 · Playbooks" },
  { id: "market_scout", label: "Market & risk", roleTag: "04 · Live news" },
  { id: "sporting_director", label: "Director gate", roleTag: "05 · Critic" },
  { id: "report_synthesizer", label: "Final dossier", roleTag: "06 · Dossier" },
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
      // Backend offline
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
            setErrorBanner(evt.errors.join("; ") || "Stream failed");
          }
        },
        controller.signal
      );
      await refreshSessions();
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        if (err instanceof ApiError && err.status === 503) {
          setErrorBanner(
            "GEMINI_API_KEY is missing in .env. Add your Google AI Studio key and restart FastAPI to stream committee sessions. Player explorer, 96-club matchday profiles, and playbook search already work offline."
          );
        } else {
          setErrorBanner((err as Error).message || "Cannot reach FastAPI server");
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
    <div className="space-y-6">
      {/* Page title placed on calm open canvas space */}
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="font-mono text-xs text-ink-muted">01 · Committee</div>
          <h1 className="mt-1 text-[28px] font-medium leading-[1.15] text-ink">
             European recruitment committee
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">
            Shortlist Top-5-League targets across SQLite match stats, tactical role playbooks, Transfermarkt contracts, and live injury news
          </p>
        </div>
        <span className="font-mono text-xs text-ink-muted">
          6 specialist nodes · Max 2 revisions
        </span>
      </header>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-9">
          <div className="rounded-xl border border-line bg-card p-6 shadow-card">
            <label
              htmlFor="recruitment-brief"
              className="block text-[13px] font-medium text-ink"
            >
              Scouting brief
            </label>
            <textarea
              id="recruitment-brief"
              rows={3}
              value={briefInput}
              onChange={(e) => setBriefInput(e.target.value)}
              placeholder="Role, tactical system, age limit, preferred foot, and maximum fee in EUR millions"
              className="mt-2 w-full rounded-lg border border-line-strong bg-canvas p-3 text-[14px] leading-5 text-ink placeholder-ink-muted focus:border-ember focus:outline-none"
            />

            <div className="mt-3 flex flex-wrap gap-2">
              {PRESET_BRIEFS.map((preset, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setBriefInput(preset)}
                  className="rounded-lg border border-line bg-panel px-3 py-1.5 text-left text-xs text-ink-secondary transition-colors duration-150 ease-out hover:border-line-strong hover:text-ink"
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
                  className="inline-flex h-10 items-center gap-2 rounded-lg bg-ember px-4 text-[14px] font-medium text-[#FDFBF7] transition-[background-color,transform] duration-150 ease-out hover:bg-ember-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember"
                >
                  <Play className="h-4 w-4" strokeWidth={1.5} />
                  Convene committee
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStopStream}
                  className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-panel px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-elevated active:scale-[0.98]"
                >
                  <Square className="h-4 w-4 text-[#dc2626]" strokeWidth={1.5} />
                  Stop stream
                </button>
              )}
            </div>

            {errorBanner && (
              <div className="mt-4 flex items-start gap-2.5 rounded-lg border border-ember/30 bg-ember-subtle p-3.5 text-xs leading-5 text-ink">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-ember"
                  strokeWidth={1.5}
                />
                <span>{errorBanner}</span>
              </div>
            )}
          </div>

          <AgentStreamPanel
            title="Deliberation stages"
            steps={COMMITTEE_STEPS}
            completedNodes={completedNodes}
            isStreaming={isStreaming}
            revisionCount={revisionCount}
            logs={logs}
            threadId={activeThreadId}
          />

          {report && (
            <div className="space-y-6">
              <div className="rounded-xl border border-line bg-card p-6 shadow-card">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
                  <div>
                    <span className="font-mono text-xs text-ember">
                      {report.brief.sub_position ||
                        report.brief.position ||
                        "Recruitment dossier"}
                    </span>
                    <h2 className="mt-1 text-xl font-medium text-ink">
                      {report.brief.target_role}
                    </h2>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs text-ink-muted tabular-nums">
                    <span>{report.recommendations.length} targets</span>
                    <span>{report.revision_count} revisions</span>
                  </div>
                </div>

                <p className="mt-4 text-[14px] leading-6 text-ink-secondary">
                  {report.executive_summary}
                </p>

                {report.rejected_or_flagged_notes.length > 0 && (
                  <div className="mt-4 rounded-lg border border-line bg-panel p-4">
                    <div className="text-xs font-medium text-ink">
                      Sporting director notes
                    </div>
                    <ul className="mt-2 space-y-1 text-xs leading-5 text-ink-secondary">
                      {report.rejected_or_flagged_notes.map((note, idx) => (
                        <li key={idx}>• {note}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>

              <MetricComparisonChart
                title="Shortlist per-90 comparison"
                subtitle="2024/25 Top-5 European League SQLite stats and Transfermarkt valuations"
                players={chartSeries}
                metrics={[
                  {
                    key: "prog_passes_p90",
                    label: "Progressive passes / 90",
                    decimals: 2,
                  },
                  {
                    key: "prog_carries_p90",
                    label: "Progressive carries / 90",
                    decimals: 2,
                  },
                  {
                    key: "pass_cmp_pct",
                    label: "Pass completion",
                    decimals: 1,
                    suffix: "%",
                  },
                  {
                    key: "tkl_int_p90",
                    label: "Tackles + interceptions / 90",
                    decimals: 2,
                  },
                  {
                    key: "npxg_p90",
                    label: "Non-penalty xG / 90",
                    decimals: 2,
                  },
                  {
                    key: "sca_p90",
                    label: "Shot-creating actions / 90",
                    decimals: 2,
                  },
                  {
                    key: "market_value_eur_m",
                    label: "Market value",
                    decimals: 1,
                    prefix: "€",
                    suffix: "M",
                    lowerIsBetter: true,
                  },
                ]}
              />

              <div className="space-y-4">
                {report.recommendations.map((rec: RecommendedTarget) => (
                  <div
                    key={rec.player_name}
                    className="rounded-xl border border-line bg-card p-6 shadow-card"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                      <div>
                        <div className="flex items-center gap-2.5">
                          <span className="rounded bg-ember px-2 py-0.5 font-mono text-xs font-medium text-[#FDFBF7] tabular-nums">
                            #{rec.rank}
                          </span>
                          <h3 className="text-base font-medium text-ink">
                            {rec.player_name}
                          </h3>
                          <span className="text-[13px] text-ink-secondary">
                            {rec.squad} · {rec.league}
                          </span>
                        </div>
                        <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-xs text-ink-muted tabular-nums">
                          <span>
                            Age {rec.age !== null ? Math.round(rec.age) : "—"}
                          </span>
                          <span>Foot {rec.candidate_data.foot || "—"}</span>
                          <span>
                            {rec.candidate_data.minutes.toLocaleString()} mins
                          </span>
                          <span>
                            {rec.market_value_eur_m !== null
                              ? `€${rec.market_value_eur_m.toFixed(1)}M`
                              : "Unvalued"}
                          </span>
                          <span>
                            Expires{" "}
                            {rec.market_risk.contract_expiration_date || "—"}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-4">
                        <span className="font-mono text-xs text-ink-secondary">
                          {rec.recommendation_tier}
                        </span>
                        <div className="text-right font-mono tabular-nums">
                          <div className="text-2xl font-medium leading-none text-ink">
                            {rec.overall_score.toFixed(1)}
                          </div>
                          <div className="mt-1 text-xs text-ink-muted">
                            Score / 10
                          </div>
                        </div>
                      </div>
                    </div>

                    <p className="mt-4 text-[14px] leading-6 text-ink">
                      {rec.executive_verdict}
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="rounded-lg border border-line bg-canvas p-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-ink">
                            Tactical fit (Playbook RAG)
                          </span>
                          <span className="font-mono text-ink tabular-nums">
                            {rec.tactical_evaluation.tactical_fit_score.toFixed(1)} / 10
                          </span>
                        </div>
                        <p className="mt-2 text-[13px] leading-5 text-ink-secondary">
                          {rec.tactical_evaluation.system_fit_summary}
                        </p>
                        {rec.tactical_evaluation.benchmark_alignment.length > 0 && (
                          <ul className="mt-2.5 space-y-1 font-mono text-xs text-ink-secondary">
                            {rec.tactical_evaluation.benchmark_alignment
                              .slice(0, 3)
                              .map((b, i) => (
                                <li key={i}>• {b}</li>
                              ))}
                          </ul>
                        )}
                      </div>

                      <div className="rounded-lg border border-line bg-canvas p-4">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-ink">
                            Market, contract & live risk
                          </span>
                          <span className="font-mono text-ink-secondary tabular-nums">
                            {rec.market_risk.value_for_money_score.toFixed(1)} / 10 ·{" "}
                            {rec.market_risk.risk_level} risk
                          </span>
                        </div>
                        <p className="mt-2 text-[13px] leading-5 text-ink-secondary">
                          {rec.market_risk.risk_summary}
                        </p>
                        <div className="mt-2.5 font-mono text-xs text-ink-muted">
                          {rec.market_risk.availability_status} ·{" "}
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

        {/* Saved SQLite Checkpoint Sessions */}
        <div className="xl:col-span-3">
          <div className="rounded-xl border border-line bg-card p-5 shadow-card">
            <div className="flex items-center justify-between border-b border-line pb-3">
              <h2 className="text-sm font-medium text-ink">Saved sessions</h2>
              <span className="font-mono text-xs text-ink-muted tabular-nums">
                {sessions.length}
              </span>
            </div>

            {sessions.length === 0 ? (
              <p className="mt-4 text-[13px] leading-5 text-ink-muted">
                Completed committee dossiers persist in SQLite checkpoints across restarts
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {sessions.map((s) => {
                  const isSelected = activeThreadId === s.thread_id;
                  return (
                    <div
                      key={s.thread_id}
                      className={`rounded-lg border p-3 transition-colors duration-150 ease-out ${
                        isSelected
                          ? "border-ember bg-ember-subtle"
                          : "border-line bg-canvas hover:border-line-strong"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectSession(s.thread_id)}
                          className="flex-1 text-left"
                        >
                          <div className="flex items-center gap-2 text-xs font-medium text-ink">
                            <FileText
                              className="h-4 w-4 shrink-0 text-ink-muted"
                              strokeWidth={1.5}
                            />
                            <span className="line-clamp-1">
                              {s.target_role || s.raw_request}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-ink-secondary">
                            {s.raw_request}
                          </p>
                        </button>

                        <button
                          type="button"
                          aria-label="Delete session"
                          onClick={() => handleDeleteSession(s.thread_id)}
                          className="rounded p-1 text-ink-muted transition-colors hover:text-[#dc2626]"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between font-mono text-xs text-ink-muted tabular-nums">
                        <span className="text-ink-secondary">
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
    </div>
  );
}
