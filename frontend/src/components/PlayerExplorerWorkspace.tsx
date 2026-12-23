"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Search } from "lucide-react";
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
  const [comparison, setComparison] = useState<PlayerComparisonResponse | null>(null);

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
  }, [league, subPosition, maxAge, maxValue, preferredFoot, minMinutes, sortBy]);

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
      <div className="rounded-xl border border-line bg-card p-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-ink">
              Quantitative SQLite player explorer
            </h2>
            <p className="mt-1 text-sm text-ink-secondary">
              Deterministic multi-filter scouting over{" "}
              {meta ? meta.total_players.toLocaleString() : "2,707"} Top-5 European League players (select 2–4 rows to compare head-to-head)
            </p>
          </div>
          {selectedNames.length > 0 && (
            <button
              type="button"
              onClick={() => setSelectedNames([])}
              className="rounded bg-burnt-subtle px-2.5 py-1 text-xs font-medium text-burnt hover:bg-burnt hover:text-[#FCFBF7]"
            >
              Clear selection ({selectedNames.length}/4)
            </button>
          )}
        </div>

        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
          <div>
            <label className="block text-xs font-medium text-ink-secondary">League</label>
            <select
              value={league}
              onChange={(e) => setLeague(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 text-xs text-ink focus:border-burnt focus:outline-none"
            >
              <option value="">All 5 leagues</option>
              {(meta?.leagues || ["Premier League", "La Liga", "Serie A", "Bundesliga", "Ligue 1"]).map(
                (lg) => (
                  <option key={lg} value={lg}>
                    {lg}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Sub-position</label>
            <select
              value={subPosition}
              onChange={(e) => setSubPosition(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 text-xs text-ink focus:border-burnt focus:outline-none"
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
            <label className="block text-xs font-medium text-ink-secondary">Max age</label>
            <input
              type="number"
              value={maxAge}
              onChange={(e) => setMaxAge(e.target.value)}
              placeholder="23"
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 font-mono text-xs text-ink tabular-nums focus:border-burnt focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Max value (€M)</label>
            <input
              type="number"
              value={maxValue}
              onChange={(e) => setMaxValue(e.target.value)}
              placeholder="30"
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 font-mono text-xs text-ink tabular-nums focus:border-burnt focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Foot</label>
            <select
              value={preferredFoot}
              onChange={(e) => setPreferredFoot(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 text-xs text-ink focus:border-burnt focus:outline-none"
            >
              <option value="">Any foot</option>
              <option value="left">Left</option>
              <option value="right">Right</option>
              <option value="both">Both</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Min minutes</label>
            <input
              type="number"
              value={minMinutes}
              onChange={(e) => setMinMinutes(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 font-mono text-xs text-ink tabular-nums focus:border-burnt focus:outline-none"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-ink-secondary">Rank metric</label>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="mt-1 w-full rounded-lg border border-line-strong bg-canvas px-2.5 py-2 font-mono text-xs text-ink focus:border-burnt focus:outline-none"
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
          title={`Head-to-head comparison (${comparison.players_compared.join(" vs ")})`}
          subtitle="Click rows in the table below to add or remove up to 4 players"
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
      )}

      {/* Results Table */}
      <div className="overflow-hidden rounded-xl border border-line bg-card">
        <div className="flex items-center justify-between border-b border-line px-5 py-3.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink">
            <Search className="h-3.5 w-3.5 text-burnt" strokeWidth={1.75} />
            <span>
              {loading ? "Querying SQLite…" : `${players.length} matching players`}
            </span>
          </div>
          <span className="font-mono text-xs text-ink-muted">
            Sorted by {sortBy}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-line bg-panel text-ink-secondary">
                <th className="w-10 px-4 py-2.5 font-semibold">Cmp</th>
                <th className="px-4 py-2.5 font-semibold">Player</th>
                <th className="px-4 py-2.5 font-semibold">Squad</th>
                <th className="px-3 py-2.5 text-right font-semibold">Age</th>
                <th className="px-3 py-2.5 text-right font-semibold">Mins</th>
                <th className="px-3 py-2.5 text-right font-semibold">PrgP/90</th>
                <th className="px-3 py-2.5 text-right font-semibold">PrgC/90</th>
                <th className="px-3 py-2.5 text-right font-semibold">Cmp%</th>
                <th className="px-3 py-2.5 text-right font-semibold">Tkl+Int</th>
                <th className="px-3 py-2.5 text-right font-semibold">npxG/90</th>
                <th className="px-4 py-2.5 text-right font-semibold">Value</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {players.map((p) => {
                const isSelected = selectedNames.includes(p.player_name);
                return (
                  <tr
                    key={`${p.player_name}-${p.squad}`}
                    onClick={() => toggleSelect(p.player_name)}
                    className={`cursor-pointer transition-colors ${
                      isSelected ? "bg-burnt-subtle" : "hover:bg-panel/80"
                    }`}
                  >
                    <td className="px-4 py-2.5">
                      <span
                        className={`inline-flex h-4 w-4 items-center justify-center rounded border ${
                          isSelected
                            ? "border-burnt bg-burnt text-[#FCFBF7]"
                            : "border-line-strong bg-canvas"
                        }`}
                      >
                        {isSelected && <Check className="h-3 w-3" strokeWidth={2.2} />}
                      </span>
                    </td>
                    <td className="px-4 py-2.5">
                      <div className="font-semibold text-ink">{p.player_name}</div>
                      <div className="text-[11px] text-ink-muted">
                        {p.sub_position || p.pos_group} · {p.foot || "—"}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-ink-secondary">
                      <div className="font-medium text-ink">{p.squad}</div>
                      <div className="text-[11px] text-ink-muted">{p.league}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-ink-secondary tabular-nums">
                      {p.age ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-ink-secondary tabular-nums">
                      {p.minutes}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono font-medium text-ink tabular-nums">
                      {p.prog_passes_p90 ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-ink-secondary tabular-nums">
                      {p.prog_carries_p90 ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-ink-secondary tabular-nums">
                      {p.pass_cmp_pct !== null ? `${p.pass_cmp_pct}%` : "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-ink-secondary tabular-nums">
                      {p.tkl_int_p90 ?? "—"}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-ink-secondary tabular-nums">
                      {p.npxg_p90 ?? "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono font-semibold text-burnt tabular-nums">
                      {p.market_value_eur_m !== null ? `€${p.market_value_eur_m}M` : "—"}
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
