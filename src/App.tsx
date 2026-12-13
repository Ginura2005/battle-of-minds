import React, { useState } from "react";
import { useStore } from "./store";
import { STAFF_ROLES, type StaffRole } from "./types";
import { Badge } from "./ui";
import Registration from "./views/Registration";
import TeamBuilder from "./views/TeamBuilder";
import Tournament from "./views/Tournament";
import CheckIn from "./views/CheckIn";
import Dashboard from "./views/Dashboard";
import Analytics from "./views/Analytics";
import AuditLog from "./views/AuditLog";

const TABS = [
  "Registration",
  "Team Builder",
  "Tournament",
  "Check-In",
  "Dashboard",
  "Analytics",
  "Audit Log",
] as const;
type Tab = (typeof TABS)[number];

const STAGE_LABEL: Record<string, { label: string; color: string }> = {
  setup: { label: "Team Building", color: "yellow" },
  pods: { label: "Pod Stage", color: "blue" },
  championship: { label: "Championship", color: "purple" },
  completed: { label: "Completed", color: "green" },
};

export default function App() {
  const { state, role, setRole, syncStatus } = useStore();
  const [tab, setTab] = useState<Tab>("Registration");
  const stage = STAGE_LABEL[state.stage];
  const stats = [
    { label: "Participants", value: state.participants.filter((p) => !p.duplicateOf).length, accent: "text-white" },
    { label: "Teams", value: state.teams.length, accent: "text-sky-300" },
    { label: "Matches", value: state.matches.filter((m) => m.status === "done").length, accent: "text-emerald-300" },
  ];
  const syncLabel =
    syncStatus === "synced" ? "● Cloud synced"
    : syncStatus === "pending" ? "● Syncing…"
    : syncStatus === "connecting" ? "● Connecting…"
    : syncStatus === "offline" ? "● Offline — queued"
    : "● Sync error";
  const syncCls =
    syncStatus === "synced" ? "border-emerald-400/20 bg-emerald-400/10 text-emerald-200"
    : syncStatus === "pending" || syncStatus === "connecting" ? "border-amber-400/20 bg-amber-400/10 text-amber-200"
    : syncStatus === "offline" ? "border-sky-400/20 bg-sky-400/10 text-sky-200"
    : "border-red-400/20 bg-red-400/10 text-red-200";

  if (tab === "Dashboard") {
    return <Dashboard onExit={() => setTab("Tournament")} />;
  }

  return (
    <div className="min-h-screen">
      <header className="no-print sticky top-0 z-40 border-b border-slate-200/10 bg-slate-950/92 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-4">
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 place-items-center rounded-2xl border border-blue-300/20 bg-gradient-to-br from-blue-600 via-sky-500 to-emerald-400 text-2xl shadow-lg shadow-blue-950/40">♟️</span>
            <div>
              <h1 className="text-lg font-black uppercase tracking-[0.1em] text-white sm:text-xl">{state.event.name || "Battle of Minds"}</h1>
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-300">
                <span className="font-bold uppercase tracking-[0.18em] text-slate-400">Tournament Manager</span>
                <Badge color={stage.color}>{stage.label}</Badge>
              </div>
            </div>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <div className="hidden items-center gap-2 lg:flex">
              {stats.map((item) => (
                <div key={item.label} className="rounded-2xl border border-slate-200/10 bg-slate-900/70 px-3 py-2 text-center">
                  <div className={`text-base font-black ${item.accent}`}>{item.value}</div>
                  <div className="text-[10px] font-bold uppercase tracking-[0.18em] text-slate-500">{item.label}</div>
                </div>
              ))}
            </div>
            <span
              className={`rounded-full border px-3 py-2 text-xs font-bold uppercase tracking-[0.16em] ${syncCls}`}
              title="Tournament state syncs live to Firebase. If venue wifi drops, writes queue locally and flush when connection returns."
            >
              {syncLabel}
            </span>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as StaffRole)}
              className="max-w-[46vw] rounded-2xl border border-slate-200/10 bg-slate-900/85 px-3 py-2.5 text-sm font-bold text-white sm:max-w-none sm:px-4 sm:py-3"
              title="Acting role — controls what actions are available"
            >
              {STAFF_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
          </div>
        </div>
        <nav className="mx-auto flex max-w-7xl gap-2 overflow-x-auto px-4 pb-4">
          {TABS.map((t) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`whitespace-nowrap rounded-2xl px-4 py-3 text-sm font-black uppercase tracking-[0.08em] transition-all ${
                tab === t
                  ? "bg-white text-slate-950 shadow-lg shadow-slate-950/30"
                  : "border border-slate-200/10 bg-slate-900/55 text-slate-300 hover:bg-slate-800/85 hover:text-white"
              }`}
            >
              {t}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:py-8">
        {tab === "Registration" && <Registration />}
        {tab === "Team Builder" && <TeamBuilder />}
        {tab === "Tournament" && <Tournament />}
        {tab === "Check-In" && <CheckIn />}
        {tab === "Analytics" && <Analytics />}
        {tab === "Audit Log" && <AuditLog />}
      </main>
    </div>
  );
}
