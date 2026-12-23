"use client";

import { useEffect, useState } from "react";
import { BookOpen, Compass, Shield, Users } from "lucide-react";
import { getHealth } from "@/lib/api";
import type { HealthResponse } from "@/lib/types";
import { MatchdayWorkspace } from "@/components/MatchdayWorkspace";
import { PlayerExplorerWorkspace } from "@/components/PlayerExplorerWorkspace";
import { RecruitmentWorkspace } from "@/components/RecruitmentWorkspace";
import { HalftoneFloor } from "@/components/ReelPrimitives";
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
    label: "Split-screen duel",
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
    <div className="flex min-h-screen flex-col bg-paper lg:flex-row">
      {/* Sticky 272px desktop sidebar so labels never wrap inside buttons and nav stays visible on scroll */}
      <aside className="w-full shrink-0 border-b border-line bg-paper-sheet p-4 lg:sticky lg:top-0 lg:flex lg:h-screen lg:w-[272px] lg:flex-col lg:justify-between lg:overflow-y-auto lg:border-r lg:border-b-0">
        <div>
          <div className="flex h-10 items-center justify-between px-2">
            <div className="flex items-center gap-2.5">
              <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md border-2 border-gold bg-ink font-display text-xs text-paper">
                xG
              </span>
              <div className="flex items-baseline gap-0.5 leading-none">
                <span className="font-sans text-lg font-light text-ink">xg</span>
                <span className="font-display text-base text-ink">SCOUT</span>
              </div>
            </div>
            <span className="font-mono text-xs text-ink-muted tabular-nums">
              v0.5
            </span>
          </div>

          <div className="mt-6 mb-2 px-2 text-xs text-ink-muted">Workspaces</div>
          <nav className="space-y-1.5">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`flex min-h-10 w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-[13.5px] leading-5 transition-colors duration-150 ease-out focus-visible:outline focus-visible:outline-2 focus-visible:outline-gold ${
                    isActive
                      ? "border-2 border-gold bg-paper font-medium text-ink shadow-sheet"
                      : "border-2 border-transparent text-ink-soft hover:bg-paper hover:text-ink"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span className="inline-flex w-4 shrink-0 items-center justify-center">
                      <Icon
                        className={`h-4 w-4 ${
                          isActive ? "text-ink" : "text-ink-muted"
                        }`}
                        strokeWidth={1.5}
                      />
                    </span>
                    <span className="whitespace-nowrap">{item.label}</span>
                  </span>
                  <span className="flex shrink-0 items-center gap-1.5 font-mono text-xs text-ink-muted tabular-nums">
                    {isActive && (
                      <span className="h-2 w-2 rounded-full bg-teal" />
                    )}
                    <span>{item.index}</span>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 lg:mt-0 lg:pb-12">
          <div className="mb-2 px-2 text-xs text-ink-muted">Data layer</div>
          <div className="relative overflow-hidden rounded-xl border border-line bg-paper px-4 pt-4 pb-6">
            <HalftoneFloor
              tone={apiOffline ? "coral" : "teal"}
              heightClass="h-3.5"
            />
            <div className="relative z-10 flex items-center justify-between text-xs">
              <span className="flex items-center gap-2 font-medium text-ink">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${
                    apiOffline ? "bg-coral" : "bg-teal"
                  }`}
                />
                FastAPI engine
              </span>
              <span className="font-mono text-ink-muted tabular-nums">:8000</span>
            </div>

            {apiOffline ? (
              <p className="relative z-10 mt-2.5 text-xs leading-5 text-ink-soft">
                Start backend with{" "}
                <code className="font-mono text-ink">
                  uvicorn app.main:app --reload
                </code>
              </p>
            ) : (
              <div className="relative z-10 mt-3 space-y-1.5 text-xs text-ink-soft">
                <div className="flex justify-between gap-2">
                  <span>Top-5 players</span>
                  <span className="font-mono font-medium text-ink tabular-nums">
                    {health?.sqlite_players_count.toLocaleString() ?? "2,707"}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Playbook chunks</span>
                  <span className="font-mono font-medium text-ink tabular-nums">
                    {health?.chroma_playbook_chunks ?? 24}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Gemini key</span>
                  <span
                    className={`font-mono font-medium ${
                      health?.gemini_api_key_configured
                        ? "text-teal-dark"
                        : "text-coral-dark"
                    }`}
                  >
                    {health?.gemini_api_key_configured ? "Ready" : "Set .env"}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
      </aside>

      {/* min-w-0 prevents Flexbox intrinsic table width from overflowing 1024px viewports */}
      <main className="min-w-0 flex-1 bg-paper p-5 sm:p-6 lg:p-8">
        <div
          key={activeTab}
          className="mx-auto w-full max-w-[1440px] animate-enter"
        >
          {activeTab === "recruitment" && <RecruitmentWorkspace />}
          {activeTab === "matchday" && <MatchdayWorkspace />}
          {activeTab === "explorer" && <PlayerExplorerWorkspace />}
          {activeTab === "knowledge" && <SystemKnowledgeWorkspace />}
        </div>
      </main>
    </div>
  );
}
