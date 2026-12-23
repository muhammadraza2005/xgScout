"use client";

interface SeriesEntry {
  playerName: string;
  squad: string;
  metrics: Record<string, number | null | undefined>;
}

export interface MetricSpec {
  key: string;
  label: string;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  lowerIsBetter?: boolean;
}

interface MetricComparisonChartProps {
  title: string;
  subtitle?: string;
  players: SeriesEntry[];
  metrics: MetricSpec[];
}

function formatFigure(
  value: number,
  decimals = 2,
  prefix = "",
  suffix = ""
): string {
  return `${prefix}${value.toFixed(decimals)}${suffix}`;
}

export function MetricComparisonChart({
  title,
  subtitle,
  players,
  metrics,
}: MetricComparisonChartProps) {
  if (players.length === 0) return null;

  return (
    <div className="rounded-2xl border border-line bg-paper-sheet p-6 shadow-sheet">
      <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-line pb-4">
        <div>
          <h3 className="text-base font-medium text-ink">{title}</h3>
          {subtitle && (
            <p className="mt-1 text-[13px] text-ink-soft">{subtitle}</p>
          )}
        </div>
        <div className="flex items-center gap-4 text-xs text-ink-muted">
          <span className="inline-flex items-center gap-1.5 text-ink">
            <span className="h-2.5 w-2.5 rounded-sm bg-teal" />
            Leader
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#C8C4D0]" />
            Peer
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
          const decimals = m.decimals ?? 2;

          return (
            <div key={m.key} className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-ink">{m.label}</span>
                <span className="font-mono text-ink-muted">
                  {m.lowerIsBetter ? "Lowest fee leads" : "Per 90"}
                </span>
              </div>

              <div className="space-y-1.5">
                {players.map((p) => {
                  const raw = p.metrics[m.key];
                  const val = typeof raw === "number" ? raw : null;
                  const pct =
                    val !== null
                      ? Math.max(4, Math.min(100, (val / maxVal) * 100))
                      : 0;
                  const isLeader =
                    val !== null && Math.abs(val - bestVal) < 0.0001;

                  return (
                    <div
                      key={`${m.key}-${p.playerName}`}
                      className="grid grid-cols-12 items-center gap-3 text-[13px]"
                    >
                      <div className="col-span-4 truncate sm:col-span-3">
                        <span
                          className={
                            isLeader ? "font-medium text-ink" : "text-ink-soft"
                          }
                        >
                          {p.playerName}
                        </span>
                      </div>

                      <div className="col-span-6 sm:col-span-7">
                        <div className="h-2.5 w-full overflow-hidden rounded bg-paper-well">
                          <div
                            className={`h-full rounded ${
                              isLeader ? "bg-teal" : "bg-[#C8C4D0]"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>

                      <div className="col-span-2 text-right font-mono text-xs tabular-nums">
                        <span
                          className={
                            isLeader
                              ? "font-medium text-ink"
                              : "text-ink-soft"
                          }
                        >
                          {val !== null
                            ? formatFigure(
                                val,
                                decimals,
                                m.prefix ?? "",
                                m.suffix ?? ""
                              )
                            : "—"}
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
