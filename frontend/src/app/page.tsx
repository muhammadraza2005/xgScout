"use client";

import { useEffect, useState } from "react";
import { BookOpen, Compass, Shield, Users } from "lucide-react";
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
  index: string;
  icon: typeof Users;
}[] = [
  {
    id: "recruitment",
    label: "Recruitment committee",
    index: "01",
    icon: Users,
  },
  {
    id: "matchday",
    label: "Matchday briefing",
    index: "02",
    icon: Shield,
  },
  {
    id: "explorer",
    label: "Player explorer",
    index: "03",
    icon: Compass,
  },
  {
    id: "knowledge",
    label: "Playbooks & graph",
    index: "04",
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
      {/* 256px quiet sidebar on 4px grid: p-4 (16px), section label mt-6 mb-2 (24/8), h-9 (36px) rows with gap-1 (4px) */}
      <aside className="w-full shrink-0 border-b border-line bg-panel p-4 lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex h-9 items-center justify-between px-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-6 w-6 items-center justify-center rounded bg-ember font-mono text-xs font-medium text-[#FDFBF7]">
              xG
            </span>
            <span className="text-[17px] font-medium leading-none text-ink">
              xgScout
            </span>
          </div>
          <span className="font-mono text-xs text-ink-muted tabular-nums">
            v0.5
          </span>
        </div>

        <div className="mt-6 mb-2 px-2 text-xs text-ink-muted">Workspaces</div>
        <nav className="space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                className={`flex h-9 w-full items-center justify-between rounded-lg px-2.5 text-[14px] transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-ember ${
                  isActive
                    ? "border border-line bg-card font-medium text-ink shadow-card"
                    : "text-ink-secondary hover:bg-elevated/70 hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-2.5">
                  <span className="inline-flex w-4 items-center justify-center">
                    <Icon
                      className={`h-4 w-4 ${
                        isActive ? "text-ink" : "text-ink-muted"
                      }`}
                      strokeWidth={1.5}
                    />
                  </span>
                  <span>{item.label}</span>
                </span>
                <span className="flex items-center gap-1.5 font-mono text-xs text-ink-muted tabular-nums">
                  {isActive && (
                    <span className="h-1.5 w-1.5 rounded-full bg-ember" />
                  )}
                  <span>{item.index}</span>
                </span>
              </button>
            );
          })}
        </nav>

        <div className="mt-6 mb-2 px-2 text-xs text-ink-muted">Data layer</div>
        <div className="rounded-xl border border-line bg-card p-4 shadow-card">
          <div className="flex items-center justify-between text-xs">
            <span className="flex items-center gap-2 font-medium text-ink">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  apiOffline ? "bg-[#dc2626]" : "bg-[#16a34a]"
                }`}
              />
              FastAPI engine
            </span>
            <span className="font-mono text-ink-muted tabular-nums">:8000</span>
          </div>

          {apiOffline ? (
            <p className="mt-2.5 text-xs leading-5 text-ink-secondary">
              Start backend with{" "}
              <code className="font-mono text-ink">
                uvicorn app.main:app --reload
              </code>
            </p>
          ) : (
            <div className="mt-3 space-y-1.5 text-xs text-ink-secondary">
              <div className="flex justify-between">
                <span>Top-5 players</span>
                <span className="font-mono text-ink tabular-nums">
                  {health?.sqlite_players_count.toLocaleString() ?? "2,707"}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Playbook chunks</span>
                <span className="font-mono text-ink tabular-nums">
                  {health?.chroma_playbook_chunks ?? 24}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Gemini key</span>
                <span
                  className={`font-mono ${
                    health?.gemini_api_key_configured
                      ? "text-ink"
                      : "text-ember"
                  }`}
                >
                  {health?.gemini_api_key_configured ? "Configured" : "Missing"}
                </span>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Fluid content area capped at 1440px with 24-32px page padding */}
      <main className="flex-1 bg-canvas p-6 lg:p-8">
        <div key={activeTab} className="mx-auto max-w-[1440px] animate-enter">
          {activeTab === "recruitment" && <RecruitmentWorkspace />}
          {activeTab === "matchday" && <MatchdayWorkspace />}
          {activeTab === "explorer" && <PlayerExplorerWorkspace />}
          {activeTab === "knowledge" && <SystemKnowledgeWorkspace />}
        </div>
      </main>
    </div>
  );
}
