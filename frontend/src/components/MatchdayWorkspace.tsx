"use client";

import { useEffect, useRef, useState } from "react";
import { AlertCircle, Crosshair, Play, Shield, Square, Zap } from "lucide-react";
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
  { id: "opposition_data_analyst", label: "Opposition SQL", roleTag: "01 SQUAD" },
  { id: "tactical_rag_strategist", label: "Blueprint RAG", roleTag: "02 RAG" },
  { id: "opposition_availability_scout", label: "Team news", roleTag: "03 LIVE" },
  { id: "head_analyst_synthesizer", label: "Game plan", roleTag: "04 SYNTH" },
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
            setErrorBanner(evt.errors.join("; ") || "Matchday briefing stream failed");
          }
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error).name !== "AbortError") {
        if (err instanceof ApiError && err.status === 503) {
          setErrorBanner(
            "GEMINI_API_KEY is not configured in .env yet. Notice the deterministic SQLite opposition snapshot below already works offline across all 96 Top-5-League clubs."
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
      {/* Matchup Configuration & Tactical Pitch */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="rounded-xl border border-line bg-card p-6 lg:col-span-8">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-ink">
                Matchday opposition tactical briefing
              </h2>
              <p className="mt-1 text-sm text-ink-secondary">
                Select any of the 96 Top-5 European League squads for instant SQLite telemetry and multi-agent game-plan synthesis
              </p>
            </div>
            <span className="rounded bg-burnt-subtle px-2 py-0.5 font-mono text-xs font-medium text-burnt tabular-nums">
              {squads.length || 96} clubs indexed
            </span>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold text-ink">
                Opposition club
              </label>
              <select
                value={opponentSquad}
                onChange={(e) => setOpponentSquad(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink focus:border-burnt focus:outline-none"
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
              <label className="block text-xs font-semibold text-ink">
                Our club (optional reference)
              </label>
              <select
                value={ourSquad}
                onChange={(e) => setOurSquad(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 text-sm text-ink focus:border-burnt focus:outline-none"
              >
                <option value="">Generic setup</option>
                {squads.map((s) => (
                  <option key={s.squad} value={s.squad}>
                    {s.squad} ({s.league})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-ink">
                Our tactical shape
              </label>
              <select
                value={ourFormation}
                onChange={(e) => setOurFormation(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3 py-2 font-mono text-sm text-ink focus:border-burnt focus:outline-none"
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
            <label className="block text-xs font-semibold text-ink">
              Coaching focus
            </label>
            <input
              type="text"
              value={tacticalFocus}
              onChange={(e) => setTacticalFocus(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-line-strong bg-canvas px-3.5 py-2 text-sm text-ink focus:border-burnt focus:outline-none"
            />
          </div>

          <div className="mt-5 flex items-center gap-3">
            {!isStreaming ? (
              <button
                type="button"
                onClick={handleStreamBriefing}
                className="inline-flex items-center gap-2 rounded-lg bg-burnt px-4 py-2 text-sm font-medium text-[#FCFBF7] transition-colors hover:bg-burnt-mid"
              >
                <Play className="h-4 w-4" strokeWidth={1.75} />
                Stream matchday briefing
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  abortRef.current?.abort();
                  setIsStreaming(false);
                }}
                className="inline-flex items-center gap-2 rounded-lg border border-line-strong bg-panel px-4 py-2 text-sm font-medium text-ink"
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

        <div className="lg:col-span-4">
          <TacticalPitchCard
            formation={ourFormation}
            caption={`Our matchday structure (${ourSquad || "Active XI"})`}
          />
        </div>
      </div>

      {(isStreaming || completedNodes.length > 0) && (
        <AgentStreamPanel
          title="Matchday opposition analysis pipeline"
          steps={MATCHDAY_STEPS}
          completedNodes={completedNodes}
          isStreaming={isStreaming}
          logs={logs}
        />
      )}

      {/* Deterministic SQLite Opposition Snapshot */}
      {snapshot && (
        <div className="rounded-xl border border-line bg-card p-6">
          <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-4">
            <div>
              <span className="font-mono text-xs font-medium text-burnt">
                {snapshot.league}
              </span>
              <h3 className="mt-0.5 text-lg font-semibold text-ink">
                {snapshot.squad} — SQLite statistical profile
              </h3>
            </div>
            <div className="flex flex-wrap gap-2">
              {snapshot.tactical_style_tags.map((tag) => (
                <span
                  key={tag}
                  className="rounded border border-burnt/30 bg-burnt-subtle px-2.5 py-1 text-xs font-medium text-burnt"
                >
                  {tag}
                </span>
              ))}
            </div>
          </div>

          <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              { label: "Pass completion", val: `${snapshot.outfield_averages.pass_cmp_pct}%` },
              { label: "Prog passes / 90", val: String(snapshot.outfield_averages.prog_passes_p90) },
              { label: "Prog carries / 90", val: String(snapshot.outfield_averages.prog_carries_p90) },
              { label: "Shot creation / 90", val: String(snapshot.outfield_averages.sca_p90) },
              { label: "Tkl + Int / 90", val: String(snapshot.outfield_averages.tkl_int_p90) },
              { label: "Squad market value", val: `€${snapshot.total_market_value_eur_m}M` },
            ].map((stat) => (
              <div
                key={stat.label}
                className="rounded-lg border border-line bg-panel px-3.5 py-3"
              >
                <div className="text-xs text-ink-muted">{stat.label}</div>
                <div className="mt-1 font-mono text-xl font-semibold text-ink tabular-nums">
                  {loadingSnapshot ? "…" : stat.val}
                </div>
              </div>
            ))}
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-lg border border-line bg-panel p-4">
              <h4 className="text-xs font-semibold text-ink">Primary goal threats</h4>
              <div className="mt-2.5 space-y-2">
                {snapshot.top_goal_threats.map((p) => (
                  <div key={p.player_name} className="flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-ink">{p.player_name}</div>
                      <div className="text-[11px] text-ink-muted">
                        {p.sub_position || p.pos_group} · {p.goals} Gls
                      </div>
                    </div>
                    <span className="font-mono font-medium text-burnt tabular-nums">
                      {p.npxg_p90 ?? 0} npxG/90
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-panel p-4">
              <h4 className="text-xs font-semibold text-ink">Build-up progression hubs</h4>
              <div className="mt-2.5 space-y-2">
                {snapshot.top_progression_hubs.map((p) => (
                  <div key={p.player_name} className="flex items-center justify-between text-xs">
                    <div>
                      <div className="font-medium text-ink">{p.player_name}</div>
                      <div className="text-[11px] text-ink-muted">
                        {p.sub_position || p.pos_group} · {p.pass_cmp_pct ?? 0}% Cmp
                      </div>
                    </div>
                    <span className="font-mono font-medium text-burnt tabular-nums">
                      {p.prog_passes_p90 ?? 0} PrgP/90
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-lg border border-line bg-panel p-4">
              <h4 className="text-xs font-semibold text-ink">
                Statistical pressing & mismatch triggers
              </h4>
              <div className="mt-2.5 space-y-2">
                {snapshot.statistical_vulnerabilities.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    No severe low-completion or discipline outliers among 600+ min starters
                  </p>
                ) : (
                  snapshot.statistical_vulnerabilities.slice(0, 3).map((v, idx) => (
                    <div key={idx} className="text-xs">
                      <div className="flex items-center justify-between font-medium text-ink">
                        <span>{v.player_name}</span>
                        <span className="rounded bg-burnt-subtle px-1.5 py-0.5 font-mono text-[10px] text-burnt">
                          {v.trigger_type}
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-ink-muted">{v.detail}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Multi-Agent Synthesized Matchday Tactical Briefing */}
      {briefing && (
        <div className="space-y-6">
          <div className="rounded-xl border border-line bg-card p-6">
            <h3 className="text-lg font-semibold text-ink">
              Synthesized matchday game plan vs {briefing.opponent_squad}
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-secondary">
              {briefing.opponent_style_summary}
            </p>
            <div className="mt-4 rounded-lg border border-burnt/30 bg-burnt-subtle p-4 text-sm font-medium leading-relaxed text-ink">
              {briefing.recommended_approach}
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg border border-line bg-panel p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Zap className="h-4 w-4 text-burnt" strokeWidth={1.6} />
                  In possession
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-ink-secondary">
                  {briefing.in_possession_plan.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-line bg-panel p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Crosshair className="h-4 w-4 text-burnt" strokeWidth={1.6} />
                  Out of possession & pressing
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-ink-secondary">
                  {briefing.out_of_possession_pressing.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>

              <div className="rounded-lg border border-line bg-panel p-4">
                <div className="flex items-center gap-2 text-xs font-semibold text-ink">
                  <Shield className="h-4 w-4 text-burnt" strokeWidth={1.6} />
                  Transition guardrails
                </div>
                <ul className="mt-2.5 space-y-1.5 text-xs leading-relaxed text-ink-secondary">
                  {briefing.transition_guardrails.map((item, i) => (
                    <li key={i}>• {item}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-line bg-card p-6">
              <h4 className="text-base font-semibold text-ink">
                Key threat containment assignments
              </h4>
              <div className="mt-4 space-y-3">
                {briefing.key_threats.map((kt) => (
                  <div
                    key={kt.player_name}
                    className="rounded-lg border border-line bg-panel p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-ink">
                        {kt.player_name}{" "}
                        <span className="text-xs font-normal text-ink-muted">
                          ({kt.sub_position || "Starter"})
                        </span>
                      </span>
                      <span className="rounded bg-burnt px-2 py-0.5 font-mono text-[11px] font-medium text-[#FCFBF7]">
                        {kt.threat_category}
                      </span>
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-ink-muted">
                      {kt.evidence_metrics} · {kt.availability_note}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
                      {kt.neutralization_plan}
                    </p>
                  </div>
                ))}
              </div>
            </div>

            <div className="rounded-xl border border-line bg-card p-6">
              <h4 className="text-base font-semibold text-ink">
                Targetable opposition vulnerabilities
              </h4>
              <div className="mt-4 space-y-3">
                {briefing.vulnerabilities.map((v, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-line bg-panel p-4"
                  >
                    <div className="text-sm font-semibold text-ink">
                      {v.zone_or_phase}
                    </div>
                    <div className="mt-1 font-mono text-[11px] text-burnt">
                      Evidence: {v.statistical_evidence}
                    </div>
                    <p className="mt-2 text-xs leading-relaxed text-ink-secondary">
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
