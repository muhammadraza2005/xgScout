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
  const [briefing, setBriefing] = useState<MatchdayTacticalBriefing | null>(null);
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
            "GEMINI_API_KEY is missing in .env. Notice the SQLite opposition profile below works immediately offline across all 96 Top-5-League clubs."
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

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="font-mono text-xs text-ink-muted">02 · Matchday</div>
          <h1 className="mt-1 text-[28px] font-medium leading-[1.15] text-ink">
            Opposition tactical briefing
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">
            Profile starter tendencies, build-up hubs, pressing triggers, and live injury availability for any Top-5 European League opponent
          </p>
        </div>
        <span className="font-mono text-xs text-ink-muted tabular-nums">
          {squads.length || 96} clubs indexed
        </span>
      </header>

      {/* Asymmetric split: 8-col configuration card beside 4-col tactical pitch diagram */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-card p-6 shadow-card lg:col-span-8">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-medium text-ink">
                Opposition club
              </label>
              <select
                value={opponentSquad}
                onChange={(e) => setOpponentSquad(e.target.value)}
                className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink focus:border-ember focus:outline-none"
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
                className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink focus:border-ember focus:outline-none"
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
                className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-3 font-mono text-[13px] text-ink focus:border-ember focus:outline-none"
              >
                {FORMATIONS.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="mt-4">
            <label className="block text-xs font-medium text-ink">
              Coaching focus
            </label>
            <input
              type="text"
              value={tacticalFocus}
              onChange={(e) => setTacticalFocus(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-3 text-[13px] text-ink focus:border-ember focus:outline-none"
            />
          </div>

          <div className="mt-5 flex items-center gap-3">
            {!isStreaming ? (
              <button
                type="button"
                onClick={handleStreamBriefing}
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-ember px-4 text-[14px] font-medium text-[#FDFBF7] transition-[background-color,transform] duration-150 ease-out hover:bg-ember-hover active:scale-[0.98] focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember"
              >
                <Play className="h-4 w-4" strokeWidth={1.5} />
                Stream briefing
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setIsStreaming(false);
                }}
                className="inline-flex h-10 items-center gap-2 rounded-lg border border-line-strong bg-panel px-4 text-[14px] font-medium text-ink"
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

        <div className="lg:col-span-4">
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

      {/* SQLite Opposition Profile: 4 equal 28px stat cards above 3 breakdown lists */}
      {snapshot && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <div>
              <span className="font-mono text-xs text-ember">
                {snapshot.league}
              </span>
              <h2 className="mt-0.5 text-xl font-medium text-ink">
                {snapshot.squad} statistical profile
              </h2>
            </div>
            <div className="flex flex-wrap gap-2">
              {snapshot.tactical_style_tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-line bg-card px-2.5 py-1 text-xs text-ink-secondary"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          {/* 4 compact stat cards: label + 28px tabular figure + context line (unslop stat card pass) */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <div className="text-xs text-ink-muted">Pass completion</div>
              <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : `${snapshot.outfield_averages.pass_cmp_pct.toFixed(1)}%`}
              </div>
              <div className="mt-2 text-xs text-ink-secondary">
                Outfield regulars (450+ mins)
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <div className="text-xs text-ink-muted">Progressive passes</div>
              <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : snapshot.outfield_averages.prog_passes_p90.toFixed(2)}
              </div>
              <div className="mt-2 text-xs text-ink-secondary">
                Per 90 starter average
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <div className="text-xs text-ink-muted">Shot creation</div>
              <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ink tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : snapshot.outfield_averages.sca_p90.toFixed(2)}
              </div>
              <div className="mt-2 text-xs text-ink-secondary">
                SCA per 90 · {snapshot.total_goals} league goals
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <div className="text-xs text-ink-muted">Squad valuation</div>
              <div className="mt-2 font-mono text-[28px] font-medium leading-none text-ember tabular-nums">
                {loadingSnapshot
                  ? "…"
                  : `€${snapshot.total_market_value_eur_m.toFixed(1)}M`}
              </div>
              <div className="mt-2 text-xs text-ink-secondary">
                {snapshot.squad_size} registered players
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <h3 className="text-[13px] font-medium text-ink">
                Primary goal threats
              </h3>
              <div className="mt-3 space-y-2.5">
                {snapshot.top_goal_threats.map((p) => (
                  <div
                    key={p.player_name}
                    className="flex items-baseline justify-between border-t border-line pt-2.5 first:border-t-0 first:pt-0"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-ink">
                        {p.player_name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {p.sub_position || p.pos_group} · {p.goals} goals
                      </div>
                    </div>
                    <span className="font-mono text-xs text-ink tabular-nums">
                      {(p.npxg_p90 ?? 0).toFixed(2)} npxG/90
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <h3 className="text-[13px] font-medium text-ink">
                Build-up progression hubs
              </h3>
              <div className="mt-3 space-y-2.5">
                {snapshot.top_progression_hubs.map((p) => (
                  <div
                    key={p.player_name}
                    className="flex items-baseline justify-between border-t border-line pt-2.5 first:border-t-0 first:pt-0"
                  >
                    <div>
                      <div className="text-[13px] font-medium text-ink">
                        {p.player_name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {p.sub_position || p.pos_group} ·{" "}
                        {(p.pass_cmp_pct ?? 0).toFixed(1)}% completion
                      </div>
                    </div>
                    <span className="font-mono text-xs text-ink tabular-nums">
                      {(p.prog_passes_p90 ?? 0).toFixed(2)} PrgP/90
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-5 shadow-card">
              <h3 className="text-[13px] font-medium text-ink">
                Pressing & mismatch triggers
              </h3>
              <div className="mt-3 space-y-2.5">
                {snapshot.statistical_vulnerabilities.length === 0 ? (
                  <p className="text-xs leading-5 text-ink-muted">
                    No low-completion or discipline outliers among 600+ minute starters
                  </p>
                ) : (
                  snapshot.statistical_vulnerabilities.slice(0, 3).map((v, idx) => (
                    <div
                      key={idx}
                      className="border-t border-line pt-2.5 first:border-t-0 first:pt-0"
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-[13px] font-medium text-ink">
                          {v.player_name}
                        </span>
                        <span className="font-mono text-xs text-ember">
                          {v.trigger_type}
                        </span>
                      </div>
                      <div className="mt-0.5 text-xs text-ink-muted">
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
          <div className="rounded-xl border border-line bg-card p-6 shadow-card">
            <h2 className="text-xl font-medium text-ink">
              Matchday game plan vs {briefing.opponent_squad}
            </h2>
            <p className="mt-2 text-[14px] leading-6 text-ink-secondary">
              {briefing.opponent_style_summary}
            </p>
            <div className="mt-4 rounded-lg border border-ember/30 bg-ember-subtle p-4 text-[14px] leading-6 text-ink">
              {briefing.recommended_approach}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-line bg-canvas p-4">
                <div className="text-xs font-medium text-ink">
                  In possession
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px] leading-5 text-ink-secondary">
                  {briefing.in_possession_plan.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-line bg-canvas p-4">
                <div className="text-xs font-medium text-ink">
                  Out of possession & pressing
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px] leading-5 text-ink-secondary">
                  {briefing.out_of_possession_pressing.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-line bg-canvas p-4">
                <div className="text-xs font-medium text-ink">
                  Transition guardrails
                </div>
                <ul className="mt-2.5 space-y-1.5 text-[13px] leading-5 text-ink-secondary">
                  {briefing.transition_guardrails.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-card p-6 shadow-card">
              <h3 className="text-base font-medium text-ink">
                Key threat containment
              </h3>
              <div className="mt-4 space-y-3">
                {briefing.key_threats.map((kt) => (
                  <div
                    key={kt.player_name}
                    className="rounded-lg border border-line bg-canvas p-4"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[14px] font-medium text-ink">
                        {kt.player_name}{" "}
                        <span className="text-xs font-normal text-ink-muted">
                          · {kt.sub_position || "Starter"}
                        </span>
                      </span>
                      <span className="font-mono text-xs text-ember">
                        {kt.threat_category}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-xs text-ink-muted">
                      {kt.evidence_metrics} · {kt.availability_note}
                    </div>
                    <p className="mt-2 text-[13px] leading-5 text-ink-secondary">
                      {kt.neutralization_plan}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-6 shadow-card">
              <h3 className="text-base font-medium text-ink">
                Targetable vulnerabilities
              </h3>
              <div className="mt-4 space-y-3">
                {briefing.vulnerabilities.map((v, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-line bg-canvas p-4"
                  >
                    <div className="text-[14px] font-medium text-ink">
                      {v.zone_or_phase}
                    </div>
                    <div className="mt-1 font-mono text-xs text-ink-muted">
                      {v.statistical_evidence}
                    </div>
                    <p className="mt-2 text-[13px] leading-5 text-ink-secondary">
                      {v.exploitation_plan}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
