"use client";

import { useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Compass,
  Shield,
  Users,
} from "lucide-react";
import { getHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";
import { MatchdayWorkspace } from "@/components/MatchdayWorkspace";
import { PlayerExplorerWorkspace } from "@/components/PlayerExplorerWorkspace";
import { RecruitmentWorkspace } from "@/components/RecruitmentWorkspace";
import { SystemKnowledgeWorkspace } from "@/components/SystemKnowledgeWorkspace";

type ActiveTab = "recruitment" | "matchday" | "explorer" | "knowledge";

const NAV_ITEMS: {
  id: ActiveTab;
  label: string;
  tag: string;
  icon: typeof Users;
}[] = [
  {
    id: "recruitment",
    label: "Recruitment committee",
    tag: "V1",
    icon: Users,
  },
  {
    id: "matchday",
    label: "Matchday briefing",
    tag: "V2",
    icon: Shield,
  },
  {
    id: "explorer",
    label: "Player explorer",
    tag: "SQL",
    icon: Compass,
  },
  {
    id: "knowledge",
    label: "Tactical RAG & graph",
    tag: "MCP",
    icon: BookOpen,
  },
];

export default function HomePage() {
  const [activeTab, setActiveTab] = useState<ActiveTab>("recruitment");
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [apiOffline, setApiOffline] = useState(false);

  useEffect(() => {
    getHealth()
      .then((res) => {
        setHealth(res);
        setApiOffline(false);
      })
      .catch(() => setApiOffline(true));
  }, [activeTab]);

  return (
    <div className="flex min-h-screen flex-col lg:flex-row">
      {/* Quiet 256px Graphite Sidebar (unslop layout & navigation pass) */}
      <aside className="w-full shrink-0 border-b border-white/[0.08] bg-panel p-4 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-2 py-1">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded border border-white/[0.12] bg-elevated font-mono text-xs font-medium text-turf">
              xG
            </span>
            <span className="text-base font-medium tracking-tight text-slate-100">
              xgScout
            </span>
          </div>
          <span className="font-mono text-[11px] text-slate-500">v0.5</span>
        </div>

        <div className="mt-6 px-2 text-xs text-slate-500">Workspaces</div>
        <nav className="mt-2 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-xs transition-colors ${
                  isActive
                    ? "border border-white/[0.1] bg-elevated font-medium text-slate-100"
                    : "text-slate-400 hover:bg-card hover:text-slate-200"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-slate-200" : "text-slate-500"
                    }`}
                    strokeWidth={1.5}
                  />
                  <span>{item.label}</span>
                </span>
                <span className="font-mono text-[10px] text-slate-500">{item.tag}</span>
              </button>
            );
          })}
        </nav>

        {/* Backend Telemetry Signature Card */}
        <div className="mt-8 rounded-lg border border-white/[0.06] bg-canvas p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 text-slate-300">
              <span
                className={`h-2 w-2 rounded-full ${
                  apiOffline ? "bg-red-500" : "bg-turf"
                }`}
              />
              FastAPI backend
            </span>
            <Activity className="h-3.5 w-3.5 text-slate-500" strokeWidth={1.5} />
          </div>

          {apiOffline ? (
            <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
              Offline on :8000. Run{" "}
              <code className="font-mono text-slate-300">
                uvicorn app.main:app --reload
              </code>
            </p>
          ) : (
            <div className="mt-2.5 space-y-1 font-mono text-[11px] text-slate-400 tabular-nums">
              <div className="flex justify-between">
                <span>Top-5 players</span>
                <span className="text-slate-200">
                  {health?.sqlite_players_count.toLocaleString() ?? "2,707"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>RAG playbooks</span>
                <span className="text-slate-200">
                  {health?.chroma_playbook_chunks ?? 24} chunks
                </span>
              </div>
              <div className="flex justify-between">
                <span>Gemini key</span>
                <span
                  className={
                    health?.gemini_api_key_configured
                      ? "text-turf"
                      : "text-amber-400"
                  }
                >
                  {health?.gemini_api_key_configured ? "Ready" : "Set .env"}
                </span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Fluid Main Content Canvas */}
      <main className="flex-1 p-6 lg:p-8">
        <div className="mx-auto max-w-[1440px]">
          {activeTab === "recruitment" && <RecruitmentWorkspace />}
          {activeTab === "matchday" && <MatchdayWorkspace />}
          {activeTab === "explorer" && <PlayerExplorerWorkspace />}
          {activeTab === "knowledge" && <SystemKnowledgeWorkspace />}
        </div>
      </main>
    </div>
  );
}
