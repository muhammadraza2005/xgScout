"use client";

interface SeriesEntry {
  playerName: string;
  squad: string;
  metrics: Record<string, number | null | undefined>;
}

interface MetricSpec {
  key: string;
  label: string;
  unit?: string;
  lowerIsBetter?: boolean;
}

interface MetricComparisonChartProps {
  title: string;
  subtitle?: string;
  players: SeriesEntry[];
  metrics: MetricSpec[];
}

export function MetricComparisonChart({
  title,
  subtitle,
  players,
  metrics,
}: MetricComparisonChartProps) {
  if (players.length === 0) return null;

  return (
    <div className="rounded-xl border border-line bg-card p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-line pb-4">
        <div>
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          {subtitle && <p className="mt-0.5 text-xs text-ink-muted">{subtitle}</p>}
        </div>
        <div className="flex items-center gap-4 text-xs text-ink-secondary">
          <span className="inline-flex items-center gap-1.5 font-medium text-ink">
            <span className="h-2.5 w-2.5 rounded-sm bg-burnt" />
            Metric leader
          </span>
          <span className="inline-flex items-center gap-1.5 text-ink-muted">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#C5BFAE]" />
            Comparison peer
          </span>
        </div>
      </div>

      <div className="mt-5 space-y-5">
        {metrics.map((m) => {
          const numericVals = players
            .map((p) => p.metrics[m.key])
            .filter((v): v is number => typeof v === "number" && !Number.isNaN(v));

          if (numericVals.length === 0) return null;

          const maxVal = Math.max(...numericVals, 0.01);
          const bestVal = m.lowerIsBetter
            ? Math.min(...numericVals)
            : Math.max(...numericVals);

          return (
            <div key={m.key} className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-ink">{m.label}</span>
                <span className="font-mono text-ink-muted">
                  {m.lowerIsBetter ? "Lower cost leads" : "Per 90 / rate"}
                </span>
              </div>

              <div className="space-y-1.5">
                {players.map((p) => {
                  const raw = p.metrics[m.key];
                  const val = typeof raw === "number" ? raw : null;
                  const pct =
                    val !== null ? Math.max(4, Math.min(100, (val / maxVal) * 100)) : 0;
                  const isLeader = val !== null && Math.abs(val - bestVal) < 0.0001;

                  return (
                    <div
                      key={`${m.key}-${p.playerName}`}
                      className="grid grid-cols-12 items-center gap-3 text-xs"
                    >
                      <div className="col-span-4 truncate sm:col-span-3">
                        <span
                          className={
                            isLeader
                              ? "font-semibold text-ink"
                              : "text-ink-secondary"
                          }
                        >
                          {p.playerName}
                        </span>
                      </div>

                      <div className="col-span-6 sm:col-span-7">
                        <div className="h-2.5 w-full overflow-hidden rounded bg-panel">
                          <div
                            className={`h-full rounded ${
                              isLeader ? "bg-burnt" : "bg-[#C5BFAE]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="col-span-2 text-right font-mono tabular-nums">
                        <span
                          className={
                            isLeader
                              ? "font-semibold text-burnt"
                              : "text-ink-secondary"
                          }
                        >
                          {val !== null ? val.toFixed(2).replace(/\.00$/, "") : "—"}
                          {val !== null && m.unit ? m.unit : ""}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
