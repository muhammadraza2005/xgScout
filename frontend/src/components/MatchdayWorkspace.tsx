"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Play, Square } from "lucide-react";
import {
  ApiError,
  getSquadProfile,
  listSquads,
  streamSSEPost,
} from "@/lib/api";
import type {
  MatchdayTacticalBriefing,
  SSEEventPayload,
  SquadSummary,
  SquadTacticalProfile,
} from "@/lib/types";
import { AgentStreamPanel, type StepDefinition } from "./AgentStreamPanel";
import {
  AnalystReactionStrip,
  HalftoneFloor,
  PlayerCutoutCard,
  ReelHeadline,
} from "./ReelPrimitives";
import { TacticalPitchCard } from "./TacticalPitchCard";

const MATCHDAY_STEPS: StepDefinition[] = [
  {
    id: "opposition_data_analyst",
    label: "Opposition SQL",
    roleTag: "01 · Squad",
  },
  {
    id: "tactical_rag_strategist",
    label: "Playbook RAG",
    roleTag: "02 · Blueprints",
  },
  {
    id: "opposition_availability_scout",
    label: "Team news",
    roleTag: "03 · Availability",
  },
  {
    id: "head_analyst_synthesizer",
    label: "Game plan",
    roleTag: "04 · Synthesis",
  },
];

const FORMATIONS = ["4-3-3", "4-2-3-1", "3-4-2-1", "4-4-2"];

function compactTriggerBadge(detail: string): string {
  const pctMatch = detail.match(/([0-9.]+%\s*[a-zA-Z]+\s*[a-zA-Z]*)/);
  if (pctMatch) return pctMatch[1].trim();
  const cardsMatch = detail.match(/([0-9]+\s*yellows,\s*[0-9]+\s*reds)/);
  if (cardsMatch) return cardsMatch[1];
  return detail.slice(0, 22);
}

export function MatchdayWorkspace() {
  const [squads, setSquads] = useState<SquadSummary[]>([]);
  const [opponentSquad, setOpponentSquad] = useState("Paris S-G");
  const [ourSquad, setOurSquad] = useState("Arsenal");
  const [ourFormation, setOurFormation] = useState("4-3-3");
  const [tacticalFocus, setTacticalFocus] = useState(
    "Screen central build-up progression hubs and counter into wide fullback space"
  );

  const [snapshot, setSnapshot] = useState<SquadTacticalProfile | null>(null);
  const [loadingSnapshot, setLoadingSnapshot] = useState(false);

  const [isStreaming, setIsStreaming] = useState(false);
  const [completedNodes, setCompletedNodes] = useState<string[]>([]);
  const [logs, setLogs] = useState<string[]>([]);
  const [briefing, setBriefing] = useState<MatchdayTacticalBriefing | null>(
    null
  );
  const [errorBanner, setErrorBanner] = useState<string | null>(null);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    listSquads()
      .then((res) => setSquads(res.squads))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!opponentSquad) return;
    setLoadingSnapshot(true);
    getSquadProfile(opponentSquad)
      .then((prof) => setSnapshot(prof))
      .catch(() => setSnapshot(null))
      .finally(() => setLoadingSnapshot(false));
  }, [opponentSquad]);

  const handleStreamBriefing = async () => {
    if (!opponentSquad || isStreaming) return;
    setErrorBanner(null);
    setCompletedNodes([]);
    setLogs([]);
    setBriefing(null);
    setIsStreaming(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await streamSSEPost(
        "/tactical/briefing/stream",
        {
          opponent_squad: opponentSquad,
          our_squad: ourSquad || null,
          our_formation: ourFormation,
          tactical_focus: tacticalFocus || null,
          fetch_live_feeds: true,
        },
        (evt: SSEEventPayload) => {
          if (evt.logs?.length) {
            setLogs((prev) => [...prev, ...evt.logs]);
          }
          if (evt.event === "node_completed" && evt.node) {
            setCompletedNodes((prev) => [...prev, evt.node as string]);
          }
          if (evt.event === "briefing_ready" && evt.data.briefing) {
            setBriefing(evt.data.briefing as MatchdayTacticalBriefing);
          }
          if (evt.event === "error") {
            setErrorBanner(evt.errors.join("; ") || "Briefing stream failed");
          }
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        if (err instanceof ApiError && err.status === 503) {
          setErrorBanner(
            "GEMINI_API_KEY is missing in .env. Notice the SQLite opposition profile and gold-outlined player cut-outs below already work offline across all 96 European clubs."
          );
        } else {
          setErrorBanner((err as Error).message);
        }
      }
    } finally {
      setIsStreaming(false);
      abortRef.current = null;
    }
  };

  const leadThreat = snapshot?.top_goal_threats[0];
  const leadHub = snapshot?.top_progression_hubs[0];
  const leadTrigger = snapshot?.statistical_vulnerabilities[0];

  return (
    <div className="space-y-6">
      <ReelHeadline
        kicker="02 · Opposition analysis"
        thinLead="Dissect the opponent structure before"
        keyword="KICKOFF"
        subtitle="Profile starter tendencies, progression hubs, pressing triggers, and live availability across all 96 Top-5 European League squads"
        rightMeta={
          <span className="whitespace-nowrap font-mono text-xs text-ink-muted tabular-nums">
            {squads.length || 96} clubs indexed
          </span>
        }
      />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* 2x2 form grid so select labels like 'Arsenal (Premier League)' have ample horizontal room */}
        <div className="rounded-2xl border border-line bg-paper-sheet p-6 shadow-sheet xl:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink">
                Opposition club
              </label>
              <select
                value={opponentSquad}
                onChange={(e) => setOpponentSquad(e.target.value)}
                className="mt-1.5 block h-10 w-full truncate rounded-lg border border-line-strong bg-paper px-3 py-0 text-[13.5px] leading-10 text-ink focus:border-teal focus:outline-none"
              >
                {squads.length > 0 ? (
                  squads.map((s) => (
                    <option key={s.squad} value={s.squad}>
                      {s.squad} ({s.league})
                    </option>
                  ))
                ) : (
                  <option value="Paris S-G">Paris S-G (Ligue 1)</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink">
                Our club
              </label>
              <select
                value={ourSquad}
                onChange={(e) => setOurSquad(e.target.value)}
                className="mt-1.5 block h-10 w-full truncate rounded-lg border border-line-strong bg-paper px-3 py-0 text-[13.5px] leading-10 text-ink focus:border-teal focus:outline-none"
              >
                <option value="">Neutral reference</option>
                {squads.map((s) => (
                  <option key={s.squad} value={s.squad}>
                    {s.squad} ({s.league})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink">
                Our shape
              </label>
              <select
                value={ourFormation}
                onChange={(e) => setOurFormation(e.target.value)}
                className="mt-1.5 block h-10 w-full rounded-lg border border-line-strong bg-paper px-3 py-0 font-mono text-[13.5px] leading-10 text-ink focus:border-teal focus:outline-none"
              >
                {FORMATIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink">
                Coaching focus
              </label>
              <input
                type="text"
                value={tacticalFocus}
                onChange={(e) => setTacticalFocus(e.target.value)}
                className="mt-1.5 block h-10 w-full rounded-lg border border-line-strong bg-paper px-3 text-[13.5px] text-ink focus:border-teal focus:outline-none"
              />
            </div>
          </div>

          <div className="mt-5 flex items-center gap-3">
            {!isStreaming ? (
              <button
                type="button"
                onClick={handleStreamBriefing}
                className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border-2 border-ink bg-teal px-4 text-[14px] font-medium text-ink transition-[background-color,transform] duration-150 ease-out hover:bg-gold active:scale-[0.98]"
              >
                <Play className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
                <span>Stream briefing</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setIsStreaming(false);
                }}
                className="inline-flex h-10 shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border border-ink bg-coral-soft px-4 text-[14px] font-medium text-ink"
              >
                <Square className="h-4 w-4 shrink-0 text-ink" strokeWidth={1.75} />
                <span>Stop stream</span>
              </button>
            )}
          </div>

          {errorBanner && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-coral bg-coral-soft p-3.5 text-xs leading-5 text-ink">
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0 text-ink"
                strokeWidth={1.5}
              />
              <span>{errorBanner}</span>
            </div>
          )}
        </div>

        <div className="xl:col-span-4">
          <TacticalPitchCard
            formation={ourFormation}
            caption={`Matchday shape · ${ourSquad || "Starting XI"}`}
          />
        </div>
      </div>

      {(isStreaming || completedNodes.length > 0) && (
        <AgentStreamPanel
          title="Opposition analysis stages"
          steps={MATCHDAY_STEPS}
          completedNodes={completedNodes}
          isStreaming={isStreaming}
          logs={logs}
        />
      )}

      {snapshot && (
        <section className="space-y-5">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div className="flex flex-wrap items-baseline gap-2">
              <span className="font-sans text-xl font-light text-ink">
                {snapshot.league} dossier on
              </span>
              <span className="font-display text-2xl text-ink">
                {snapshot.squad}
              </span>
            </div>
            <div className="flex flex-wrap gap-2">
              {snapshot.tactical_style_tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded-md border border-gold bg-paper-sheet px-2.5 py-1 text-xs font-medium text-ink"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* 4 Stat Cards with generous bottom padding above delicate h-3.5 halftone floor */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
              <HalftoneFloor tone="teal" heightClass="h-3.5" />
              <div className="relative z-10 text-xs text-ink-muted">
                Pass completion
              </div>
              <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : `${snapshot.outfield_averages.pass_cmp_pct.toFixed(1)}%`}
              </div>
              <div className="relative z-10 mt-2 text-xs text-ink-soft">
                Outfield regulars (450+ mins)
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
              <HalftoneFloor tone="gold" heightClass="h-3.5" />
              <div className="relative z-10 text-xs text-ink-muted">
                Progressive passes
              </div>
              <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : snapshot.outfield_averages.prog_passes_p90.toFixed(2)}
              </div>
              <div className="relative z-10 mt-2 text-xs text-ink-soft">
                Per 90 starter average
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
              <HalftoneFloor tone="teal" heightClass="h-3.5" />
              <div className="relative z-10 text-xs text-ink-muted">
                Shot creation
              </div>
              <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : snapshot.outfield_averages.sca_p90.toFixed(2)}
              </div>
              <div className="relative z-10 mt-2 text-xs text-ink-soft">
                SCA per 90 · {snapshot.total_goals} goals
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-line bg-paper-sheet px-5 pt-5 pb-7 shadow-sheet">
              <HalftoneFloor tone="gold" heightClass="h-3.5" />
              <div className="relative z-10 text-xs text-ink-muted">
                Squad valuation
              </div>
              <div className="relative z-10 mt-2 font-display text-[26px] leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : `€${snapshot.total_market_value_eur_m.toFixed(0)}M`}
              </div>
              <div className="relative z-10 mt-2 text-xs text-ink-soft">
                {snapshot.squad_size} registered players
              </div>
            </div>
          </div>

          {/* 3 Spotlight Columns: fixed-height cut-out wrapper + gap-protected list rows */}
          <div className="grid grid-cols-1 gap-5 xl:grid-cols-3">
            {/* Goal Threat Spotlight */}
            <div className="flex flex-col rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
              {leadThreat && (
                <div className="h-[228px]">
                  <PlayerCutoutCard
                    playerName={leadThreat.player_name}
                    squad={`${leadThreat.goals} league goals`}
                    role={leadThreat.sub_position || "Goal Threat"}
                    metricBadge={`${(leadThreat.npxg_p90 ?? 0).toFixed(2)} npxG/90`}
                    floorTone="coral"
                    tilt="left"
                    prop="trophy"
                    compact
                  />
                </div>
              )}
              <h3 className="mt-4 text-[13.5px] font-medium text-ink">
                Primary goal threats
              </h3>
              <div className="mt-2.5 space-y-2">
                {snapshot.top_goal_threats.map((p) => (
                  <div
                    key={p.player_name}
                    className="flex items-baseline justify-between gap-3 border-t border-line pt-2 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium text-ink">
                      {p.player_name}
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono text-ink-soft tabular-nums">
                      {(p.npxg_p90 ?? 0).toFixed(2)} npxG/90
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Build-Up Hub Spotlight */}
            <div className="flex flex-col rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
              {leadHub && (
                <div className="h-[228px]">
                  <PlayerCutoutCard
                    playerName={leadHub.player_name}
                    squad={`${(leadHub.pass_cmp_pct ?? 0).toFixed(1)}% completion`}
                    role={leadHub.sub_position || "Build-Up Hub"}
                    metricBadge={`${(leadHub.prog_passes_p90 ?? 0).toFixed(2)} PrgP/90`}
                    floorTone="teal"
                    tilt="none"
                    prop="trophy"
                    compact
                  />
                </div>
              )}
              <h3 className="mt-4 text-[13.5px] font-medium text-ink">
                Build-up progression hubs
              </h3>
              <div className="mt-2.5 space-y-2">
                {snapshot.top_progression_hubs.map((p) => (
                  <div
                    key={p.player_name}
                    className="flex items-baseline justify-between gap-3 border-t border-line pt-2 text-xs"
                  >
                    <span className="min-w-0 truncate font-medium text-ink">
                      {p.player_name}
                    </span>
                    <span className="shrink-0 whitespace-nowrap font-mono text-ink-soft tabular-nums">
                      {(p.prog_passes_p90 ?? 0).toFixed(2)} PrgP/90
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Pressing Trigger Spotlight */}
            <div className="flex flex-col rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
              {leadTrigger && (
                <div className="h-[228px]">
                  <PlayerCutoutCard
                    playerName={leadTrigger.player_name}
                    squad={leadTrigger.trigger_type}
                    role={leadTrigger.sub_position}
                    metricBadge={compactTriggerBadge(leadTrigger.detail)}
                    floorTone="gold"
                    tilt="right"
                    prop="rain"
                    compact
                  />
                </div>
              )}
              <h3 className="mt-4 text-[13.5px] font-medium text-ink">
                Pressing & mismatch triggers
              </h3>
              <div className="mt-2.5 space-y-2">
                {snapshot.statistical_vulnerabilities.length === 0 ? (
                  <p className="text-xs leading-5 text-ink-muted">
                    No low-completion or discipline outliers among 600+ minute starters
                  </p>
                ) : (
                  snapshot.statistical_vulnerabilities.slice(0, 3).map((v, i) => (
                    <div
                      key={i}
                      className="border-t border-line pt-2 text-xs"
                    >
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="min-w-0 truncate font-medium text-ink">
                          {v.player_name}
                        </span>
                        <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-coral-dark">
                          {v.trigger_type}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate text-ink-muted">
                        {v.detail}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </section>
      )}

      {briefing && (
        <div className="space-y-6">
          <div className="rounded-2xl border-2 border-gold bg-paper-sheet p-6 shadow-sheet">
            <AnalystReactionStrip
              label="ANALYST"
              verdictTitle={`Matchday game plan vs ${briefing.opponent_squad}`}
              notes={[
                briefing.opponent_style_summary,
                briefing.recommended_approach,
              ]}
            />

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-xl border border-line bg-paper p-4">
                <div className="text-xs font-medium text-ink">
                  In possession
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px] leading-5 text-ink-soft">
                  {briefing.in_possession_plan.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-line bg-paper p-4">
                <div className="text-xs font-medium text-ink">
                  Out of possession & pressing
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px] leading-5 text-ink-soft">
                  {briefing.out_of_possession_pressing.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-xl border border-line bg-paper p-4">
                <div className="text-xs font-medium text-ink">
                  Transition guardrails
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px] leading-5 text-ink-soft">
                  {briefing.transition_guardrails.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
