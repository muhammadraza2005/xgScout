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
      {/* Creamy Stone 256px Sidebar with Crisp Black Ink & Burnt Green Active States */}
      <aside className="w-full shrink-0 border-b border-line bg-panel p-4 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center justify-between px-2 py-1">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-burnt font-mono text-xs font-semibold text-[#FCFBF7]">
              xG
            </span>
            <span className="text-base font-semibold tracking-tight text-ink">
              xgScout
            </span>
          </div>
          <span className="font-mono text-[11px] text-ink-muted">v0.5</span>
        </div>

        <div className="mt-6 px-2 text-xs font-medium text-ink-muted">
          Workspaces
        </div>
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
                    ? "bg-burnt font-medium text-[#FCFBF7]"
                    : "text-ink-secondary hover:bg-elevated hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      isActive ? "text-[#FCFBF7]" : "text-burnt"
                    }`}
                    strokeWidth={1.6}
                  />
                  <span>{item.label}</span>
                </span>
                <span
                  className={`font-mono text-[10px] ${
                    isActive ? "text-[#FCFBF7]/80" : "text-ink-muted"
                  }`}
                >
                  {item.tag}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Backend Telemetry Card */}
        <div className="mt-8 rounded-lg border border-line bg-card p-3.5">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-semibold text-ink">
              <span
                className={`h-2 w-2 rounded-full ${
                  apiOffline ? "bg-red-700" : "bg-burnt"
                }`}
              />
              FastAPI backend
            </span>
            <Activity className="h-3.5 w-3.5 text-burnt" strokeWidth={1.6} />
          </div>

          {apiOffline ? (
            <p className="mt-2 text-[11px] leading-relaxed text-ink-muted">
              Offline on :8000. Run{" "}
              <code className="font-mono text-ink">
                uvicorn app.main:app --reload
              </code>
            </p>
          ) : (
            <div className="mt-2.5 space-y-1 font-mono text-[11px] text-ink-secondary tabular-nums">
              <div className="flex justify-between">
                <span>Top-5 players</span>
                <span className="font-semibold text-ink">
                  {health?.sqlite_players_count.toLocaleString() ?? "2,707"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>RAG playbooks</span>
                <span className="font-semibold text-ink">
                  {health?.chroma_playbook_chunks ?? 24} chunks
                </span>
              </div>
              <div className="flex justify-between">
                <span>Gemini key</span>
                <span className="font-semibold text-burnt">
                  {health?.gemini_api_key_configured ? "Ready" : "Set .env"}
                </span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Creamy White Fluid Main Content Canvas */}
      <main className="flex-1 bg-canvas p-6 lg:p-8">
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
