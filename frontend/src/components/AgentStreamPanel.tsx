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
    <div className="rounded-xl border border-white/[0.08] bg-card p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-3">
        <div className="flex items-center gap-2.5">
          <span
            className={`inline-block h-2 w-2 rounded-full ${
              isStreaming ? "bg-turf" : completedNodes.length > 0 ? "bg-slate-400" : "bg-slate-600"
            }`}
          />
          <h3 className="text-sm font-medium text-slate-100">{title}</h3>
        </div>
        <div className="flex items-center gap-3 font-mono text-xs text-slate-400 tabular-nums">
          {revisionCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-elevated px-2 py-0.5 text-slate-200">
              <RotateCcw className="h-3 w-3 text-slate-400" strokeWidth={1.5} />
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
              className={`rounded-lg border px-3 py-2.5 transition-colors duration-150 ${
                isActive
                  ? "border-turf/50 bg-elevated"
                  : isDone
                  ? "border-white/[0.08] bg-panel"
                  : "border-white/[0.05] bg-canvas/50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[11px] text-slate-400">{step.roleTag}</span>
                {isActive ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-turf" strokeWidth={1.5} />
                ) : isDone ? (
                  <Check className="h-3.5 w-3.5 text-turf" strokeWidth={1.5} />
                ) : (
                  <Circle className="h-3.5 w-3.5 text-slate-600" strokeWidth={1.5} />
                )}
              </div>
              <div className="mt-1.5 flex items-baseline justify-between gap-1">
                <span
                  className={`text-xs font-medium ${
                    isDone || isActive ? "text-slate-100" : "text-slate-500"
                  }`}
                >
                  {step.label}
                </span>
                {runCount > 1 && (
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {runCount}x
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {logs.length > 0 && (
        <div className="mt-4 max-h-40 overflow-y-auto rounded-lg border border-white/[0.06] bg-canvas px-3.5 py-2.5 font-mono text-xs leading-relaxed text-slate-300">
          {logs.map((entry, idx) => (
            <div key={idx} className="flex gap-2.5 py-0.5">
              <span className="select-none text-slate-500 tabular-nums">
                {String(idx + 1).padStart(2, "0")}
              </span>
              <span>{entry}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
