"use client";

import { useCallback, useEffect, useState } from "react";
import { Check } from "lucide-react";
import {
  comparePlayers,
  getPlayersMetadata,
  searchPlayers,
} from "@/lib/api";
import type {
  PlayerComparisonResponse,
  PlayerProfile,
  PlayersMetadata,
} from "@/lib/types";
import { MetricComparisonChart } from "./MetricComparisonChart";

export function PlayerExplorerWorkspace() {
  const [meta, setMeta] = useState<PlayersMetadata | null>(null);
  const [league, setLeague] = useState("");
  const [subPosition, setSubPosition] = useState("Centre-Back");
  const [maxAge, setMaxAge] = useState("23");
  const [maxValue, setMaxValue] = useState("30");
  const [preferredFoot, setPreferredFoot] = useState("");
  const [minMinutes, setMinMinutes] = useState("900");
  const [sortBy, setSortBy] = useState("prog_passes_p90");

  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [loading, setLoading] = useState(false);

  const [selectedNames, setSelectedNames] = useState<string[]>([]);
  const [comparison, setComparison] = useState<PlayerComparisonResponse | null>(
    null
  );

  useEffect(() => {
    getPlayersMetadata()
      .then((m) => setMeta(m))
      .catch(() => {});
  }, []);

  const runSearch = useCallback(async () => {
    setLoading(true);
    try {
      const res = await searchPlayers({
        league: league || undefined,
        sub_position: subPosition || undefined,
        max_age: maxAge ? Number(maxAge) : undefined,
        max_market_value_eur_m: maxValue ? Number(maxValue) : undefined,
        preferred_foot: preferredFoot || undefined,
        min_minutes: minMinutes ? Number(minMinutes) : 900,
        sort_by: sortBy,
        limit: 15,
      });
      setPlayers(res.players);
    } catch {
      setPlayers([]);
    } finally {
      setLoading(false);
    }
  }, [
    league,
    subPosition,
    maxAge,
    maxValue,
    preferredFoot,
    minMinutes,
    sortBy,
  ]);

  useEffect(() => {
    runSearch();
  }, [runSearch]);

  useEffect(() => {
    if (selectedNames.length < 2) {
      setComparison(null);
      return;
    }
    comparePlayers(selectedNames)
      .then((res) => setComparison(res))
      .catch(() => setComparison(null));
  }, [selectedNames]);

  const toggleSelect = (name: string) => {
    setSelectedNames((prev) => {
      if (prev.includes(name)) return prev.filter((n) => n !== name);
      if (prev.length >= 4) return [...prev.slice(1), name];
      return [...prev, name];
    });
  };

  const chartSeries = (comparison?.comparison || []).map((row) => ({
    playerName: String(row.player_name),
    squad: String(row.squad),
    metrics: {
      prog_passes_p90: Number(row.prog_passes_p90 ?? 0),
      prog_carries_p90: Number(row.prog_carries_p90 ?? 0),
      pass_cmp_pct: Number(row.pass_cmp_pct ?? 0),
      tkl_int_p90: Number(row.tkl_int_p90 ?? 0),
      npxg_p90: Number(row.npxg_p90 ?? 0),
      sca_p90: Number(row.sca_p90 ?? 0),
      market_value_eur_m:
        row.market_value_eur_m !== null ? Number(row.market_value_eur_m) : null,
    },
  }));

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-5">
        <div>
          <div className="font-mono text-xs text-ink-muted">03 · Database</div>
          <h1 className="mt-1 text-[28px] font-medium leading-[1.15] text-ink">
            Top-5-League player explorer
          </h1>
          <p className="mt-1.5 max-w-2xl text-[14px] text-ink-secondary">
            Filter{" "}
            {meta ? meta.total_players.toLocaleString() : "2,707"} players across
            FBref 2024/25 per-90 stats and Transfermarkt valuations, and click 2 to 4 rows to compare
          </p>
        </div>
        {selectedNames.length > 0 && (
          <button
            type="button"
            onClick={() => setSelectedNames([])}
            className="h-9 rounded-lg border border-line-strong bg-card px-3 text-xs font-medium text-ink transition-colors duration-150 ease-out hover:bg-panel"
          >
            Clear ({selectedNames.length}/4)
          </button>
        )}
      </header>

      {/* Uniform h-9 (36px) filter controls on 4px grid */}
      <div className="rounded-xl border border-line bg-card p-5 shadow-card">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <div>
            <label className="block text-xs text-ink-secondary">League</label>
            <select
              value={league}
              onChange={(e) => setLeague(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink focus:border-ember focus:outline-none"
            >
              <option value="">All 5 leagues</option>
              {(
                meta?.leagues || [
                  "Premier League",
                  "La Liga",
                  "Serie A",
                  "Bundesliga",
                  "Ligue 1",
                ]
              ).map((lg) => (
                <option key={lg} value={lg}>
                  {lg}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-ink-secondary">
              Sub-position
            </label>
            <select
              value={subPosition}
              onChange={(e) => setSubPosition(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink focus:border-ember focus:outline-none"
            >
              <option value="">Any role</option>
              {(
                meta?.sub_positions || [
                  "Centre-Back",
                  "Defensive Midfield",
                  "Central Midfield",
                  "Attacking Midfield",
                  "Left-Back",
                  "Right-Back",
                  "Left Winger",
                  "Right Winger",
                  "Centre-Forward",
                ]
              ).map((sp) => (
                <option key={sp} value={sp}>
                  {sp}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs text-ink-secondary">Max age</label>
            <input
              type="number"
              value={maxAge}
              onChange={(e) => setMaxAge(e.target.value)}
              placeholder="23"
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 font-mono text-xs text-ink tabular-nums focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-secondary">
              Max fee (€M)
            </label>
            <input
              type="number"
              value={maxValue}
              onChange={(e) => setMaxValue(e.target.value)}
              placeholder="30"
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 font-mono text-xs text-ink tabular-nums focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-secondary">Foot</label>
            <select
              value={preferredFoot}
              onChange={(e) => setPreferredFoot(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 text-xs text-ink focus:border-ember focus:outline-none"
            >
              <option value="">Any foot</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
              <option value="both">Both</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-ink-secondary">
              Min minutes
            </label>
            <input
              type="number"
              value={minMinutes}
              onChange={(e) => setMinMinutes(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 font-mono text-xs text-ink tabular-nums focus:border-ember focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs text-ink-secondary">Sort by</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="mt-1.5 h-9 w-full rounded-lg border border-line-strong bg-canvas px-2.5 font-mono text-xs text-ink focus:border-ember focus:outline-none"
            >
              {[
                "prog_passes_p90",
                "prog_carries_p90",
                "npxg_p90",
                "xag_p90",
                "sca_p90",
                "tkl_int_p90",
                "pass_cmp_pct",
                "aerial_won_pct",
                "market_value_eur_m",
              ].map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {comparison && chartSeries.length >= 2 && (
        <MetricComparisonChart
          title={`Head-to-head comparison · ${comparison.players_compared.join(" vs ")}`}
          subtitle="Click rows below to add or remove up to 4 players"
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
            { key: "npxg_p90", label: "Non-penalty xG / 90", decimals: 2 },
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
      )}

      {/* Uniformly formatted tabular-nums table with distinct header, hover, selected & focus states */}
      <div className="overflow-hidden rounded-xl border border-line bg-card shadow-card">
        <div className="flex items-center justify-between border-b border-line px-5 py-3">
          <span className="text-xs font-medium text-ink">
            {loading ? "Querying SQLite…" : `${players.length} matching players`}
          </span>
          <span className="font-mono text-xs text-ink-muted">
            Ordered by {sortBy}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-panel/70 text-ink-secondary">
                <th className="w-10 px-4 py-2.5 font-medium">Cmp</th>
                <th className="px-4 py-2.5 font-medium">Player</th>
                <th className="px-4 py-2.5 font-medium">Club</th>
                <th className="px-3 py-2.5 text-right font-medium">Age</th>
                <th className="px-3 py-2.5 text-right font-medium">Mins</th>
                <th className="px-3 py-2.5 text-right font-medium">PrgP/90</th>
                <th className="px-3 py-2.5 text-right font-medium">PrgC/90</th>
                <th className="px-3 py-2.5 text-right font-medium">Cmp%</th>
                <th className="px-3 py-2.5 text-right font-medium">Tkl+Int</th>
                <th className="px-3 py-2.5 text-right font-medium">npxG/90</th>
                <th className="px-4 py-2.5 text-right font-medium">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {players.map((p) => {
                const isSelected = selectedNames.includes(p.player_name);
                return (
                  <tr
                    key={`${p.player_name}-${p.squad}`}
                    tabIndex={0}
                    onClick={() => toggleSelect(p.player_name)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        toggleSelect(p.player_name);
                      }
                    }}
                    className={`cursor-pointer transition-colors duration-150 ease-out focus-visible:bg-ember-subtle focus-visible:outline-none ${
                      isSelected ? "bg-ember-subtle" : "hover:bg-panel/50"
                    }`}
                  >
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded border ${
                          isSelected
                            ? "border-ember bg-ember text-[#FDFBF7]"
                            : "border-line-strong bg-canvas"
                        }`}
                      >
                        {isSelected && (
                          <Check className="h-3 w-3" strokeWidth={2} />
                        )}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-[13px] font-medium text-ink">
                        {p.player_name}
                      </div>
                      <div className="text-xs text-ink-muted">
                        {p.sub_position || p.pos_group} · {p.foot || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-[13px] text-ink">{p.squad}</div>
                      <div className="text-xs text-ink-muted">{p.league}</div>
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {p.age !== null ? Math.round(p.age) : "—"}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {p.minutes.toLocaleString()}
                    </td>
                    <td className="px-3 py-3 text-right font-mono font-medium text-ink tabular-nums">
                      {p.prog_passes_p90 !== null
                        ? p.prog_passes_p90.toFixed(2)
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {p.prog_carries_p90 !== null
                        ? p.prog_carries_p90.toFixed(2)
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {p.pass_cmp_pct !== null
                        ? `${p.pass_cmp_pct.toFixed(1)}%`
                        : "—"}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {p.tkl_int_p90 !== null ? p.tkl_int_p90.toFixed(2) : "—"}
                    </td>
                    <td className="px-3 py-3 text-right font-mono text-ink-secondary tabular-nums">
                      {p.npxg_p90 !== null ? p.npxg_p90.toFixed(2) : "—"}
                    </td>
                    <td className="px-4 py-3 text-right font-mono font-medium text-ink tabular-nums">
                      {p.market_value_eur_m !== null
                        ? `€${p.market_value_eur_m.toFixed(1)}M`
                        : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
