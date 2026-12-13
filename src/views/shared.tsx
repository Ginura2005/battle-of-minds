import React from "react";
import { useStore } from "../store";
import type { Match } from "../types";
import { computeStandings, type QualColor } from "../logic/standings";
import { scoreMatch } from "../logic/score";
import { Badge } from "../ui";

export function useTeamName() {
  const { state } = useStore();
  return (id: string) => state.teams.find((t) => t.id === id)?.name ?? "?";
}

const DOT: Record<QualColor, string> = {
  green: "bg-emerald-400",
  yellow: "bg-amber-400",
  red: "bg-red-500",
};

export function StandingsTable({
  teamIds, matches, colors, big,
}: {
  teamIds: string[];
  matches: Match[];
  colors?: Record<string, QualColor>;
  big?: boolean;
}) {
  const teamName = useTeamName();
  const rows = computeStandings(teamIds, matches);
  return (
    <div className="overflow-x-auto rounded-[1.4rem] border border-slate-200/8 bg-slate-900/45">
      <table className={`w-full text-left ${big ? "text-base" : "text-sm"}`}>
      <thead>
        <tr className="border-b border-slate-200/10 text-[11px] uppercase tracking-[0.16em] text-slate-400">
          <th className="px-3 py-3 pr-2">#</th>
          <th className="py-3 pr-2">Team</th>
          <th className="py-3 pr-2 text-center" title="Played">P</th>
          <th className="py-3 pr-2 text-center" title="Win-Draw-Loss">W-D-L</th>
          <th className="py-3 pr-2 text-center font-bold" title="Match Points">MP</th>
          <th className="py-3 pr-2 text-center" title="Total Game Points">GP</th>
          <th className="px-3 py-3 text-center" title="Chess Points">♟</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.teamId} className="border-b border-slate-200/6 last:border-b-0">
            <td className="px-3 py-3 pr-2 font-black text-slate-400">{r.rank}</td>
            <td className="py-3 pr-2 font-semibold text-white">
              <span className="flex items-center gap-2">
                {colors && <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${DOT[colors[r.teamId] ?? "yellow"]}`} />}
                {teamName(r.teamId)}
                {r.tiedWithNext && <Badge color="red">tied</Badge>}
              </span>
            </td>
            <td className="py-3 pr-2 text-center text-slate-300">{r.played}</td>
            <td className="py-3 pr-2 text-center text-slate-300">{r.wins}-{r.draws}-{r.losses}</td>
            <td className="py-3 pr-2 text-center text-lg font-black text-white">{r.mp}</td>
            <td className="py-3 pr-2 text-center text-slate-200">{r.gp}</td>
            <td className="px-3 py-3 text-center text-slate-200">{r.chess}</td>
          </tr>
        ))}
      </tbody>
      </table>
    </div>
  );
}

export function MatchScoreline({ m, big }: { m: Match; big?: boolean }) {
  const teamName = useTeamName();
  const s = scoreMatch(m);
  const done = m.status === "done";
  return (
    <div className={`flex items-center gap-3 ${big ? "text-lg" : "text-sm"}`}>
      <span className={`flex-1 text-right font-bold ${done && s.winner === "A" ? "text-emerald-300" : "text-slate-100"}`}>
        {teamName(m.a)}
      </span>
      <span className={`rounded-xl border border-slate-200/10 bg-white px-3 py-1 font-black text-slate-950 ${big ? "text-xl" : ""}`}>
        {done || m.status === "inprogress" ? `${s.totalA} – ${s.totalB}` : "vs"}
      </span>
      <span className={`flex-1 font-bold ${done && s.winner === "B" ? "text-emerald-300" : "text-slate-100"}`}>
        {teamName(m.b)}
      </span>
    </div>
  );
}

export function matchStatusBadge(m: Match) {
  if (m.status === "done") return <Badge color="green">Completed{m.locked ? " 🔒" : ""}</Badge>;
  if (m.status === "inprogress") return <Badge color="yellow">In Progress</Badge>;
  return <Badge color="gray">Scheduled</Badge>;
}
