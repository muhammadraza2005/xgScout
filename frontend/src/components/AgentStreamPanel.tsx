"use client";

import { Check, Circle, Loader2, RotateCcw } from "lucide-react";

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

  return (
    <div className="rounded-xl border border-line bg-card p-5 shadow-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line pb-3">
        <div className="flex items-center gap-2">
          <span
            className={`inline-block h-1.5 w-1.5 rounded-full ${
              isStreaming
                ? "bg-ember"
                : completedNodes.length > 0
                ? "bg-ink"
                : "bg-ink-muted/40"
            }`}
          />
          <h3 className="text-sm font-medium text-ink">{title}</h3>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs text-ink-muted tabular-nums">
          {revisionCount > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded bg-ember-subtle px-2 py-0.5 text-ember">
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.5} />
              Revision {revisionCount}
            </span>
          )}
          {threadId && <span>{threadId}</span>}
        </div>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
        {steps.map((step, idx) => {
          const isDone = completedSet.has(step.id);
          const isActive = isStreaming && !isDone && idx === firstPendingIdx;
          const runCount = completedNodes.filter((n) => n === step.id).length;

          return (
            <div
              key={step.id}
              className={`rounded-lg border p-3 transition-colors duration-150 ease-out ${
                isActive
                  ? "border-ember bg-ember-subtle"
                  : isDone
                  ? "border-line-strong bg-canvas"
                  : "border-line bg-panel/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-xs text-ink-muted tabular-nums">
                  {step.roleTag}
                </span>
                {isActive ? (
                  <Loader2
                    className="h-4 w-4 animate-spin text-ember"
                    strokeWidth={1.5}
                  />
                ) : isDone ? (
                  <Check className="h-4 w-4 text-ink" strokeWidth={1.5} />
                ) : (
                  <Circle className="h-4 w-4 text-ink-muted/40" strokeWidth={1.5} />
                )}
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span
                  className={`text-[13px] ${
                    isActive
                      ? "font-medium text-ink"
                      : isDone
                      ? "text-ink"
                      : "text-ink-muted"
                  }`}
                >
                  {step.label}
                </span>
                {runCount > 1 && (
                  <span className="font-mono text-xs text-ember tabular-nums">
                    {runCount}x
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {logs.length > 0 && (
        <div className="mt-4 max-h-40 overflow-y-auto rounded-lg border border-line bg-canvas p-3 font-mono text-xs leading-5 text-ink-secondary">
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
