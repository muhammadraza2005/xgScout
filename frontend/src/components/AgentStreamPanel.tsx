"use client";

import { Check, Circle, Loader2, RotateCcw } from "lucide-react";
import { HalftoneFloor } from "./ReelPrimitives";

export interface StepDefinition {
  id: string;
  label: string;
  roleTag: string;
}

interface AgentStreamPanelProps {
  title: string;
  steps: StepDefinition[];
  completedNodes: string[];
  isStreaming: boolean;
  revisionCount?: number;
  logs: string[];
  threadId?: string | null;
}

export function AgentStreamPanel({
  title,
  steps,
  completedNodes,
  isStreaming,
  revisionCount = 0,
  logs,
  threadId,
}: AgentStreamPanelProps) {
  const completedSet = new Set(completedNodes);
  const firstPendingIdx = steps.findIndex((s) => !completedSet.has(s.id));

  const gridColsClass =
    steps.length <= 4
      ? "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
      : "grid-cols-1 sm:grid-cols-2 md:grid-cols-3 2xl:grid-cols-6";

  return (
    <div className="rounded-2xl border border-line bg-paper-sheet p-5 shadow-sheet">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-2 w-2 shrink-0 rounded-full ${
              isStreaming
                ? "bg-teal"
                : completedNodes.length > 0
                ? "bg-gold"
                : "bg-ink-muted/40"
            }`}
          />
          <h3 className="text-sm font-medium text-ink">{title}</h3>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs text-ink-muted tabular-nums">
          {revisionCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded border border-coral/40 bg-coral-soft px-2 py-0.5 font-medium text-ink">
              <RotateCcw className="h-3.5 w-3.5 text-ink" strokeWidth={1.5} />
              Revision {revisionCount}
            </span>
          )}
          {threadId && <span>{threadId}</span>}
        </div>
      </div>

      {/* Spacious 3-column grid on laptops (6-column only at 2xl) so stage tags never wrap or collide */}
      <div className={`mt-4 grid gap-3 ${gridColsClass}`}>
        {steps.map((step, idx) => {
          const isDone = completedSet.has(step.id);
          const isActive = isStreaming && !isDone && idx === firstPendingIdx;
          const runCount = completedNodes.filter((n) => n === step.id).length;

          return (
            <div
              key={step.id}
              className={`relative flex min-h-[76px] flex-col justify-between overflow-hidden rounded-xl border px-3.5 pt-3 pb-3.5 transition-colors duration-150 ease-out ${
                isActive
                  ? "border-2 border-teal bg-paper"
                  : isDone
                  ? "border border-gold bg-paper"
                  : "border-line bg-paper/60"
              }`}
            >
              {isActive && <HalftoneFloor tone="teal" heightClass="h-4" />}
              {isDone && <HalftoneFloor tone="gold" heightClass="h-3.5" />}

              <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-mono text-xs text-ink-muted tabular-nums">
                  {step.roleTag}
                </span>
                {isActive ? (
                  <Loader2
                    className="h-4 w-4 shrink-0 animate-spin text-ink"
                    strokeWidth={1.5}
                  />
                ) : isDone ? (
                  <Check
                    className="h-4 w-4 shrink-0 text-ink"
                    strokeWidth={1.75}
                  />
                ) : (
                  <Circle
                    className="h-4 w-4 shrink-0 text-ink-muted/35"
                    strokeWidth={1.5}
                  />
                )}
              </div>

              <div className="relative z-10 mt-2 flex items-baseline justify-between gap-2">
                <span
                  className={`truncate text-[13.5px] ${
                    isActive || isDone
                      ? "font-medium text-ink"
                      : "text-ink-muted"
                  }`}
                >
                  {step.label}
                </span>
                {runCount > 1 && (
                  <span className="shrink-0 font-mono text-xs font-medium text-coral-dark tabular-nums">
                    {runCount}x
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {logs.length > 0 && (
        <div className="mt-4 max-h-40 overflow-y-auto rounded-xl border border-line bg-paper p-3 font-mono text-xs leading-5 text-ink-soft">
          {logs.map((entry, idx) => (
            <div key={idx} className="flex gap-3 py-0.5">
              <span className="select-none text-ink-muted tabular-nums">
                {idx + 1}.
              </span>
              <span className="text-ink">{entry}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
