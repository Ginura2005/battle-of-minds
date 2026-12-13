import React from "react";
import { useStore } from "../store";
import { podMatches } from "../logic/pods";
import { podQualification } from "../logic/standings";
import { computeStandings } from "../logic/standings";
import { champMatches, championshipResult } from "../logic/champ";
import { Badge, Card } from "../ui";
import { MatchScoreline, StandingsTable, useTeamName } from "./shared";

const MEDALS = ["🥇", "🥈", "🥉"];

/** Projector view — read-only, auto-updates live via cross-tab sync. */
export default function Dashboard({ onExit }: { onExit: () => void }) {
  const { state } = useStore();
  const teamName = useTeamName();

  const inProgress = state.matches.filter((m) => m.status === "inprogress");
  const scheduled = state.matches.filter((m) => m.status === "scheduled");
  const completed = state.matches.filter((m) => m.status === "done");
  const champResult = championshipResult(state);

  // Leaderboard: championship standings if started, otherwise all pod results combined.
  const leaderboardIds = state.champTeamIds.length > 0 ? state.champTeamIds : state.teams.map((t) => t.id);
  const leaderboardMatches = state.champTeamIds.length > 0 ? champMatches(state) : state.matches;
  const leaderboard = computeStandings(leaderboardIds, leaderboardMatches);
  const heroStats = [
    ["Live", inProgress.length, "text-red-300"],
    ["Next", scheduled.length, "text-amber-200"],
    ["Done", completed.length, "text-emerald-300"],
  ];

  return (
    <div className="min-h-screen bg-[#020817] p-4 sm:p-6">
      <div className="mb-6 rounded-[2rem] border border-slate-200/10 bg-gradient-to-r from-slate-950 via-blue-950/70 to-slate-950 p-6 shadow-2xl">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-sm font-black uppercase tracking-[0.24em] text-emerald-200">Projector Dashboard</p>
            <h1 className="mt-2 text-4xl font-black uppercase tracking-[0.08em] text-white sm:text-5xl">
              {state.event.name} <span className="text-slate-400">Live</span>
            </h1>
            <p className="mt-3 max-w-3xl text-base text-slate-300">
              High-contrast live board for event-day display. Scores update automatically as volunteers save results.
            </p>
          </div>
          <button onClick={onExit} className="no-print rounded-2xl border border-slate-200/10 bg-slate-900/70 px-4 py-3 text-sm font-bold uppercase tracking-[0.12em] text-slate-300 hover:bg-slate-800">
          ← back to manager
          </button>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-3">
          {heroStats.map(([label, value, tone]) => (
            <div key={String(label)} className="rounded-[1.5rem] border border-slate-200/10 bg-slate-900/75 px-4 py-4">
              <div className={`text-4xl font-black ${tone}`}>{value}</div>
              <div className="mt-1 text-xs font-black uppercase tracking-[0.2em] text-slate-400">{label} Matches</div>
            </div>
          ))}
        </div>
      </div>

      {state.stage === "completed" && champResult.championId && (
        <div className="mb-6 rounded-[2rem] border-2 border-amber-300 bg-gradient-to-r from-amber-300/18 to-amber-100/8 p-8 text-center shadow-xl">
          <div className="text-7xl">🏆</div>
          <div className="mt-2 text-5xl font-black uppercase tracking-[0.08em] text-amber-100">{teamName(champResult.championId)}</div>
          <div className="mt-2 text-lg font-black uppercase tracking-[0.3em] text-amber-200/75">Battle of Minds Champion</div>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Matches column */}
        <div className="space-y-4">
          <Card>
            <h2 className="mb-4 text-xl font-black uppercase tracking-[0.1em] text-red-200">Current Matches</h2>
            <div className="space-y-3">
              {inProgress.length === 0 && <p className="text-slate-500">No match in progress</p>}
              {inProgress.map((m) => <MatchScoreline key={m.id} m={m} big />)}
            </div>
          </Card>
          <Card>
            <h2 className="mb-4 text-xl font-black uppercase tracking-[0.1em] text-sky-200">Next Up</h2>
            <div className="space-y-3">
              {scheduled.slice(0, 4).map((m) => <MatchScoreline key={m.id} m={m} big />)}
              {scheduled.length === 0 && <p className="text-slate-500">Nothing scheduled</p>}
            </div>
          </Card>
          <Card>
            <h2 className="mb-4 text-xl font-black uppercase tracking-[0.1em] text-emerald-200">Completed ({completed.length})</h2>
            <div className="space-y-2">
              {completed.slice(-6).reverse().map((m) => <MatchScoreline key={m.id} m={m} />)}
            </div>
          </Card>
        </div>

        {/* Pod standings */}
        <div className="space-y-4">
          {state.pods.map((pod) => (
            <Card key={pod.id}>
              <h2 className="mb-3 flex items-center justify-between gap-3 text-lg font-black uppercase tracking-[0.08em] text-white">
                {pod.name} <Badge color="gray">{pod.format === "bo3" ? "Best-of-3" : "Round Robin"}</Badge>
              </h2>
              <StandingsTable teamIds={pod.teamIds} matches={podMatches(pod, state.matches)} colors={podQualification(pod, state.matches)} />
            </Card>
          ))}
          {state.pods.length === 0 && <Card><p className="text-slate-500">Pods appear here once the tournament starts.</p></Card>}
        </div>

        {/* Leaderboard */}
        <Card className="h-fit">
          <h2 className="mb-4 text-xl font-black uppercase tracking-[0.1em] text-violet-200">
            {state.champTeamIds.length > 0 ? "Championship Leaderboard" : "Overall Leaderboard"}
          </h2>
          <div className="space-y-2">
            {leaderboard.map((r, i) => (
              <div key={r.teamId} className={`flex items-center gap-3 rounded-[1.4rem] border px-4 py-4 ${i === 0 ? "border-amber-300/25 bg-amber-300/12" : "border-slate-200/8 bg-slate-900/60"}`}>
                <span className="w-8 text-2xl">{MEDALS[i] ?? <span className="text-base font-bold text-zinc-500">{i + 1}</span>}</span>
                <span className="flex-1 text-lg font-black uppercase tracking-[0.05em] text-white">{teamName(r.teamId)}</span>
                <span className="text-right">
                  <span className="block text-2xl font-black text-white">{r.mp} MP</span>
                  <span className="block text-[11px] font-bold uppercase tracking-[0.16em] text-slate-400">{r.gp} GP · {r.chess} chess</span>
                </span>
              </div>
            ))}
            {leaderboard.length === 0 && <p className="text-slate-500">No teams yet</p>}
          </div>
        </Card>
      </div>
      <p className="mt-6 text-center text-xs font-bold uppercase tracking-[0.2em] text-slate-500">Updates automatically as volunteers save results — no refresh needed.</p>
    </div>
  );
}
