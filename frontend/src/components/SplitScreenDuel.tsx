"use client";

import { useState } from "react";
import type { MetricSpec } from "./MetricComparisonChart";
import { HalftoneFloor, PlayerCutoutCard } from "./ReelPrimitives";

export interface DuelPlayerEntry {
  playerName: string;
  squad: string;
  role?: string | null;
  age?: number | null;
  metrics: Record<string, number | null | undefined>;
}

function fmtVal(
  v: number | null | undefined,
  decimals = 2,
  prefix = "",
  suffix = ""
): string {
  if (typeof v !== "number" || Number.isNaN(v)) return "—";
  return `${prefix}${v.toFixed(decimals)}${suffix}`;
}

export function SplitScreenDuel({
  players,
  metrics,
}: {
  players: DuelPlayerEntry[];
  metrics: MetricSpec[];
}) {
  const [rightIdx, setRightIdx] = useState(1);

  if (players.length < 2) return null;

  const left = players[0];
  const safeRightIdx = rightIdx < players.length && rightIdx > 0 ? rightIdx : 1;
  const right = players[safeRightIdx];

  // Count category wins to award the Trophy prop
  let leftWins = 0;
  let rightWins = 0;
  for (const m of metrics) {
    const lv = left.metrics[m.key];
    const rv = right.metrics[m.key];
    if (typeof lv === "number" && typeof rv === "number" && lv !== rv) {
      if (m.lowerIsBetter) {
        if (lv < rv) leftWins++;
        else rightWins++;
      } else {
        if (lv > rv) leftWins++;
        else rightWins++;
      }
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border-2 border-gold bg-paper-sheet shadow-sheet">
      {/* Header bar with thin Urbanist + chunky Bungee keyword */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-paper px-6 py-4">
        <div className="flex flex-wrap items-baseline gap-2">
          <span className="font-sans text-lg font-light text-ink">
            Split-screen head-to-head
          </span>
          <span className="font-display text-xl text-ink">DUEL</span>
        </div>

        {players.length > 2 && (
          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-ink-muted">Challenger:</span>
            {players.slice(1).map((cand, idx) => {
              const actualIdx = idx + 1;
              const active = actualIdx === safeRightIdx;
              return (
                <button
                  key={cand.playerName}
                  type="button"
                  onClick={() => setRightIdx(actualIdx)}
                  className={`rounded-md px-2.5 py-1 font-mono text-xs transition-colors duration-150 ease-out ${
                    active
                      ? "bg-ink text-paper"
                      : "border border-line bg-paper-sheet text-ink-soft hover:text-ink"
                  }`}
                >
                  {cand.playerName}
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* 50 / 50 Split-Screen Stage with Teal & Coral Halftone Floors + Gold Cut-Outs */}
      <div className="relative grid grid-cols-1 border-b border-line md:grid-cols-2">
        {/* Left Contender Stage (Teal Halftone Floor) */}
        <div className="relative flex flex-col items-center justify-between gap-4 overflow-hidden border-b border-line bg-paper p-6 md:border-r md:border-b-0">
          <HalftoneFloor tone="teal" heightClass="h-20" />
          <div className="relative z-10 w-full max-w-[210px]">
            <PlayerCutoutCard
              playerName={left.playerName}
              squad={left.squad}
              role={left.role}
              floorTone="teal"
              tilt="left"
              prop={leftWins >= rightWins ? "trophy" : "none"}
              metricBadge={`${leftWins} categories led`}
            />
          </div>
          <div className="relative z-10 text-center">
            <div className="font-sans text-sm font-light text-ink-soft">
              {left.squad} {left.age ? `· Age ${Math.round(left.age)}` : ""}
            </div>
            <div className="caption-outlined font-display text-xl text-ink">
              {left.playerName}
            </div>
          </div>
        </div>

        {/* Center VS Medallion */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-1/2 z-20 hidden -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-gold bg-ink px-3 py-2 font-display text-sm text-paper shadow-cardGold md:flex"
        >
          VS
        </div>

        {/* Right Contender Stage (Coral Halftone Floor) */}
        <div className="relative flex flex-col items-center justify-between gap-4 overflow-hidden bg-paper p-6">
          <HalftoneFloor tone="coral" heightClass="h-20" />
          <div className="relative z-10 w-full max-w-[210px]">
            <PlayerCutoutCard
              playerName={right.playerName}
              squad={right.squad}
              role={right.role}
              floorTone="coral"
              tilt="right"
              prop={rightWins > leftWins ? "trophy" : "none"}
              metricBadge={`${rightWins} categories led`}
            />
          </div>
          <div className="relative z-10 text-center">
            <div className="font-sans text-sm font-light text-ink-soft">
              {right.squad} {right.age ? `· Age ${Math.round(right.age)}` : ""}
            </div>
            <div className="caption-outlined font-display text-xl text-ink">
              {right.playerName}
            </div>
          </div>
        </div>
      </div>

      {/* Mirrored Split-Screen Metric Bars */}
      <div className="divide-y divide-line bg-paper-sheet px-6 py-3">
        {metrics.map((m) => {
          const lv =
            typeof left.metrics[m.key] === "number"
              ? (left.metrics[m.key] as number)
              : null;
          const rv =
            typeof right.metrics[m.key] === "number"
              ? (right.metrics[m.key] as number)
              : null;
          if (lv === null && rv === null) return null;

          const maxV = Math.max(lv ?? 0, rv ?? 0, 0.01);
          const lPct = lv !== null ? Math.max(5, Math.min(100, (lv / maxV) * 100)) : 0;
          const rPct = rv !== null ? Math.max(5, Math.min(100, (rv / maxV) * 100)) : 0;

          let leftLeads = false;
          let rightLeads = false;
          if (lv !== null && rv !== null && Math.abs(lv - rv) > 0.0001) {
            if (m.lowerIsBetter) {
              leftLeads = lv < rv;
              rightLeads = rv < lv;
            } else {
              leftLeads = lv > rv;
              rightLeads = rv > lv;
            }
          } else if (lv !== null && rv === null) {
            leftLeads = true;
          } else if (rv !== null && lv === null) {
            rightLeads = true;
          }

          const dec = m.decimals ?? 2;

          return (
            <div
              key={m.key}
              className="grid grid-cols-12 items-center gap-3 py-2.5 text-xs"
            >
              {/* Left Figure + Right-Aligned Bar */}
              <div className="col-span-4 flex items-center gap-2.5">
                <span
                  className={`w-16 shrink-0 font-mono tabular-nums ${
                    leftLeads ? "font-medium text-ink" : "text-ink-muted"
                  }`}
                >
                  {fmtVal(lv, dec, m.prefix, m.suffix)}
                </span>
                <div className="flex h-2.5 flex-1 justify-end overflow-hidden rounded bg-paper-well">
                  <div
                    className={`h-full rounded ${
                      leftLeads ? "bg-teal" : "bg-[#C8C4D0]"
                    }`}
                    style={{ width: `${lPct}%` }}
                  />
                </div>
              </div>

              {/* Center Metric Label */}
              <div className="col-span-4 text-center font-sans text-[13px] font-medium text-ink">
                {m.label}
              </div>

              {/* Left-Aligned Bar + Right Figure */}
              <div className="col-span-4 flex items-center gap-2.5">
                <div className="flex h-2.5 flex-1 justify-start overflow-hidden rounded bg-paper-well">
                  <div
                    className={`h-full rounded ${
                      rightLeads ? "bg-coral" : "bg-[#C8C4D0]"
                    }`}
                    style={{ width: `${rPct}%` }}
                  />
                </div>
                <span
                  className={`w-16 shrink-0 text-right font-mono tabular-nums ${
                    rightLeads ? "font-medium text-ink" : "text-ink-muted"
                  }`}
                >
                  {fmtVal(rv, dec, m.prefix, m.suffix)}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
