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
import {
  AnalystReactionStrip,
  HalftoneFloor,
  PlayerCutoutCard,
  ReelHeadline,
} from "./ReelPrimitives";
import { SplitScreenDuel } from "./SplitScreenDuel";

const COMMITTEE_STEPS: StepDefinition[] = [
  { id: "brief_parser", label: "Brief intake", roleTag: "01 · Intake" },
  { id: "data_scout", label: "Data scout", roleTag: "02 · SQLite" },
  { id: "tactical_analyst", label: "Tactical fit", roleTag: "03 · Playbooks" },
  { id: "market_scout", label: "Market & risk", roleTag: "04 · Live news" },
  { id: "sporting_director", label: "Director gate", roleTag: "05 · Critic" },
  { id: "report_synthesizer", label: "Final dossier", roleTag: "06 · Dossier" },
];

const ARCHETYPE_PRESETS = [
  {
    playerName: "Lucas Beraldo",
    squad: "Paris S-G · €22.0M",
    role: "LCB · High-Line",
    metric: "5.87 PrgP/90",
    floor: "teal" as const,
    tilt: "left" as const,
    prop: "trophy" as const,
    brief:
      "Find 3 U23 left-footed ball-playing CBs for a high-line 4-3-3 under €25M",
  },
  {
    playerName: "Carlos Baleba",
    squad: "Brighton · U24 Pivot",
    role: "DM · Pivot #6",
    metric: "Tkl+Int & Carries",
    floor: "gold" as const,
    tilt: "none" as const,
    prop: "none" as const,
    brief:
      "Find 3 press-resistant U24 defensive midfielders (#6 pivot) with >= 900 minutes under €35M",
  },
  {
    playerName: "Bryan Mbeumo",
    squad: "Half-Space Attacker",
    role: "RW · Inside Fwd",
    metric: "npxG + Carries",
    floor: "coral" as const,
    tilt: "right" as const,
    prop: "none" as const,
    brief:
      "Find 3 U23 inside forwards with high non-penalty xG and progressive carries under €30M",
  },
];

export function RecruitmentWorkspace() {
  const [briefInput, setBriefInput] = useState(ARCHETYPE_PRESETS[0].brief);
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
            "GEMINI_API_KEY is missing in .env. Add your Google AI Studio key and restart FastAPI to stream committee sessions. Split-screen duel, 96-club matchday profiles, and playbook search already work offline."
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
    role: rec.candidate_data.sub_position,
    age: rec.age,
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

  const comparisonMetrics = [
    { key: "prog_passes_p90", label: "Progressive passes / 90", decimals: 2 },
    { key: "prog_carries_p90", label: "Progressive carries / 90", decimals: 2 },
    { key: "pass_cmp_pct", label: "Pass completion", decimals: 1, suffix: "%" },
    { key: "tkl_int_p90", label: "Tackles + interceptions / 90", decimals: 2 },
    { key: "npxg_p90", label: "Non-penalty xG / 90", decimals: 2 },
    { key: "sca_p90", label: "Shot-creating actions / 90", decimals: 2 },
    {
      key: "market_value_eur_m",
      label: "Market value",
      decimals: 1,
      prefix: "€",
      suffix: "M",
      lowerIsBetter: true,
    },
  ];

  return (
    <div className="space-y-6">
      <ReelHeadline
        kicker="01 · Multi-agent scouting"
        thinLead="Convene the recruitment committee to uncover"
        keyword="TARGETS"
        subtitle="Ground every shortlist in Top-5-League SQLite metrics, ChromaDB tactical playbooks, Transfermarkt contracts, and live injury feeds"
        rightMeta={
          <span className="whitespace-nowrap font-mono text-xs text-ink-muted">
            6 specialist nodes · Max 2 revisions
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        <div className="space-y-6 xl:col-span-9">
          {/* Full-width Brief Composer + Spacious 3-Column Role Archetype Cut-Out Row Below */}
          <div className="rounded-2xl border border-line bg-paper-sheet p-6 shadow-sheet">
            <div>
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
                className="mt-2 w-full rounded-xl border border-line-strong bg-paper p-3.5 text-[14px] leading-5 text-ink placeholder-ink-muted focus:border-teal focus:outline-none"
              />

              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                {!isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStartStream}
                    className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border-2 border-ink bg-teal px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-gold active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink"
                  >
                    <Play className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
                    <span>Convene committee</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopStream}
                    className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-ink bg-coral-soft px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 ease-out active:scale-[0.98]"
                  >
                    <Square className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
                    <span>Stop stream</span>
                  </button>
                )}
                <span className="text-xs text-ink-muted">
                  Click any gold role card below to load a preset brief
                </span>
              </div>
            </div>

            {errorBanner && (
              <div className="mt-5 flex items-start gap-2.5 rounded-xl border border-coral bg-coral-soft p-3.5 text-xs leading-5 text-ink">
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                  strokeWidth={1.5}
                />
                <span>{errorBanner}</span>
              </div>
            )}

            {/* Spacious 3-column gold-framed cut-out row with equal card heights and generous gap */}
            <div className="mt-6 border-t border-line pt-5">
              <div className="mb-3 font-mono text-xs text-ink-muted">
                Preset role archetypes
              </div>
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-3">
                {ARCHETYPE_PRESETS.map((arch) => {
                  const isSelected = briefInput.trim() === arch.brief;
                  return (
                    <button
                      key={arch.role}
                      type="button"
                      onClick={() => setBriefInput(arch.brief)}
                      className={`block h-full rounded-xl text-left transition-transform duration-150 ease-out active:scale-[0.99] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ink ${
                        isSelected ? "ring-2 ring-ink ring-offset-2 ring-offset-paper-sheet" : ""
                      }`}
                    >
                      <PlayerCutoutCard
                        playerName={arch.playerName}
                        squad={arch.squad}
                        role={arch.role}
                        metricBadge={arch.metric}
                        floorTone={arch.floor}
                        tilt={arch.tilt}
                        prop={arch.prop}
                        compact
                      />
                    </button>
                  );
                })}
              </div>
            </div>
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

          {!report && (
            <AnalystReactionStrip
              label="DIRECTOR"
              verdictTitle="Sporting director reflection gate stands by"
              notes={[
                "Audits every shortlist against age, preferred foot, 900+ minute sample size, and EUR budget caps",
                "Triggers up to 2 automatic SQLite revision cycles if candidates breach hard constraints",
              ]}
            />
          )}

          {report && (
            <div className="space-y-6">
              <div className="relative overflow-hidden rounded-2xl border-2 border-gold bg-paper-sheet px-6 pt-6 pb-8 shadow-sheet">
                <HalftoneFloor tone="gold" heightClass="h-6" />
                <div className="relative z-10 flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
                  <div className="flex flex-wrap items-baseline gap-2">
                    <span className="font-sans text-xl font-light text-ink">
                      Committee dossier for
                    </span>
                    <span className="font-display text-2xl text-ink">
                      {report.brief.target_role}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 font-mono text-xs text-ink-muted tabular-nums">
                    <span>{report.recommendations.length} targets</span>
                    <span>{report.revision_count} revisions</span>
                  </div>
                </div>

                <p className="relative z-10 mt-4 text-[15px] leading-6 text-ink">
                  {report.executive_summary}
                </p>

                {report.rejected_or_flagged_notes.length > 0 && (
                  <div className="relative z-10 mt-5">
                    <AnalystReactionStrip
                      label="CRITIC"
                      verdictTitle="Sporting director reflection notes"
                      notes={report.rejected_or_flagged_notes}
                      hasWarning
                    />
                  </div>
                )}
              </div>

              {chartSeries.length >= 2 && (
                <SplitScreenDuel
                  players={chartSeries}
                  metrics={comparisonMetrics}
                />
              )}

              {chartSeries.length > 2 && (
                <MetricComparisonChart
                  title="Full shortlist per-90 matrix"
                  subtitle="2024/25 Top-5 European League SQLite stats and Transfermarkt valuations"
                  players={chartSeries}
                  metrics={comparisonMetrics}
                />
              )}

              <div className="space-y-5">
                {report.recommendations.map((rec: RecommendedTarget, idx) => {
                  const isTop = rec.rank === 1;
                  const isHighRisk = rec.market_risk.risk_level === "high";
                  return (
                    <div
                      key={rec.player_name}
                      className="rounded-2xl border-2 border-gold bg-paper-sheet p-6 shadow-sheet"
                    >
                      <div className="grid grid-cols-1 gap-6 md:grid-cols-12">
                        <div className="md:col-span-4 lg:col-span-3">
                          <PlayerCutoutCard
                            playerName={rec.player_name}
                            squad={rec.squad}
                            role={rec.candidate_data.sub_position}
                            floorTone={
                              isHighRisk ? "coral" : isTop ? "gold" : "teal"
                            }
                            tilt={idx % 2 === 0 ? "left" : "right"}
                            prop={
                              isHighRisk ? "rain" : isTop ? "trophy" : "none"
                            }
                            metricBadge={
                              rec.market_value_eur_m !== null
                                ? `€${rec.market_value_eur_m.toFixed(1)}M`
                                : "Unvalued"
                            }
                          />
                        </div>

                        <div className="md:col-span-8 lg:col-span-9">
                          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line pb-4">
                            <div>
                              <div className="flex flex-wrap items-center gap-2.5">
                                <span className="rounded border border-ink bg-gold px-2 py-0.5 font-display text-xs text-ink tabular-nums">
                                  #{rec.rank}
                                </span>
                                <h3 className="text-lg font-medium text-ink">
                                  {rec.player_name}
                                </h3>
                                <span className="text-[13px] text-ink-soft">
                                  {rec.squad} · {rec.league}
                                </span>
                              </div>
                              <div className="mt-1.5 flex flex-wrap gap-3 font-mono text-xs text-ink-muted tabular-nums">
                                <span>
                                  Age{" "}
                                  {rec.age !== null
                                    ? Math.round(rec.age)
                                    : "—"}
                                </span>
                                <span>
                                  Foot {rec.candidate_data.foot || "—"}
                                </span>
                                <span>
                                  {rec.candidate_data.minutes.toLocaleString()}{" "}
                                  mins
                                </span>
                                <span>
                                  Expires{" "}
                                  {rec.market_risk.contract_expiration_date ||
                                    "—"}
                                </span>
                              </div>
                            </div>

                            <div className="flex items-center gap-4">
                              <span className="whitespace-nowrap rounded border border-line-strong bg-paper px-2.5 py-1 font-mono text-xs text-ink">
                                {rec.recommendation_tier}
                              </span>
                              <div className="text-right tabular-nums">
                                <div className="font-display text-2xl leading-none text-ink">
                                  {rec.overall_score.toFixed(1)}
                                </div>
                                <div className="mt-1 font-mono text-xs text-ink-muted">
                                  Score / 10
                                </div>
                              </div>
                            </div>
                          </div>

                          <p className="mt-4 text-[14px] leading-6 text-ink">
                            {rec.executive_verdict}
                          </p>

                          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            <div className="rounded-xl border border-line bg-paper p-4">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-medium text-ink">
                                  Tactical fit (Playbook RAG)
                                </span>
                                <span className="shrink-0 font-mono font-medium text-teal-dark tabular-nums">
                                  {rec.tactical_evaluation.tactical_fit_score.toFixed(
                                    1
                                  )}{" "}
                                  / 10
                                </span>
                              </div>
                              <p className="mt-2 text-[13px] leading-5 text-ink-soft">
                                {rec.tactical_evaluation.system_fit_summary}
                              </p>
                            </div>

                            <div className="rounded-xl border border-line bg-paper p-4">
                              <div className="flex items-center justify-between gap-2 text-xs">
                                <span className="font-medium text-ink">
                                  Market, contract & risk
                                </span>
                                <span className="shrink-0 font-mono text-ink-soft tabular-nums">
                                  {rec.market_risk.value_for_money_score.toFixed(
                                    1
                                  )}{" "}
                                  / 10 · {rec.market_risk.risk_level}
                                </span>
                              </div>
                              <p className="mt-2 text-[13px] leading-5 text-ink-soft">
                                {rec.market_risk.risk_summary}
                              </p>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Persisted SQLite Checkpoints Sidebar */}
        <div className="xl:col-span-3">
          <div className="rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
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
                      className={`rounded-xl border p-3 transition-colors duration-150 ease-out ${
                        isSelected
                          ? "border-2 border-gold bg-paper"
                          : "border-line bg-paper hover:border-line-strong"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSelectSession(s.thread_id)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex items-center gap-2 text-xs font-medium text-ink">
                            <FileText
                              className="h-4 w-4 shrink-0 text-ink-muted"
                              strokeWidth={1.5}
                            />
                            <span className="truncate">
                              {s.target_role || s.raw_request}
                            </span>
                          </div>
                          <p className="mt-1 line-clamp-2 text-xs text-ink-soft">
                            {s.raw_request}
                          </p>
                        </button>

                        <button
                          type="button"
                          aria-label="Delete session"
                          onClick={() => handleDeleteSession(s.thread_id)}
                          className="shrink-0 rounded p-1 text-ink-muted transition-colors hover:text-coral-dark"
                        >
                          <Trash2 className="h-4 w-4" strokeWidth={1.5} />
                        </button>
                      </div>

                      <div className="mt-2 flex items-center justify-between gap-2 font-mono text-xs text-ink-muted tabular-nums">
                        <span className="truncate text-ink">
                          {s.top_recommendation || s.status}
                        </span>
                        <span className="shrink-0">rev {s.revision_count}</span>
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
