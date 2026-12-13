import React from "react";
import { useStore } from "../store";
import { teamStatus } from "../logic/teams";
import { podMatches } from "../logic/pods";
import { computeStandings } from "../logic/standings";
import { scoreMatch } from "../logic/score";
import { champMatches, championshipResult } from "../logic/champ";
import { Btn, Card, SectionTitle } from "../ui";
import { StandingsTable, useTeamName } from "./shared";

function downloadCsv(filename: string, rows: (string | number)[][]) {
  const esc = (v: string | number) => {
    const s = String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const csv = rows.map((r) => r.map(esc).join(",")).join("\r\n");
  const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  URL.revokeObjectURL(a.href);
}

export default function Analytics() {
  const { state } = useStore();
  const teamName = useTeamName();

  const active = state.participants.filter((p) => !p.duplicateOf);
  const done = state.matches.filter((m) => m.status === "done");
  const chessGames = done.length * 2;
  const unoGames = done.length;
  const ppt = state.event.playersPerTeam;
  const statuses = state.teams.map((t) => teamStatus(t, ppt));
  const champResult = championshipResult(state);

  // Final ranking: champion first, then remaining championship standings, then non-qualifiers by pod results.
  const champIds = new Set(state.champTeamIds);
  const podRows = computeStandings(
    state.teams.filter((t) => !champIds.has(t.id)).map((t) => t.id),
    state.matches.filter((m) => m.stage === "pod"),
  );
  const finalRanking = [
    ...champResult.standings.map((r) => r.teamId),
    ...podRows.map((r) => r.teamId),
  ];

  const exportParticipants = () =>
    downloadCsv("participants.csv", [
      ["Name", "Email", "Phone", "Org", "Chess Exp", "UNO Exp", "Team", "Pool", "Check-in", "Notes"],
      ...active.map((p) => {
        const team = state.teams.find((t) => t.playerIds.includes(p.id));
        return [p.name, p.email, p.phone, p.org, p.chessExp, p.unoExp, team?.name ?? "", team ? "" : p.pool, p.checkin, p.notes];
      }),
    ]);

  const exportStandings = () => {
    const rows: (string | number)[][] = [["Stage", "Group", "Rank", "Team", "Played", "W", "D", "L", "Match Pts", "Game Pts", "Chess Pts"]];
    for (const pod of state.pods) {
      for (const r of computeStandings(pod.teamIds, podMatches(pod, state.matches))) {
        rows.push(["Pod Stage", pod.name, r.rank, teamName(r.teamId), r.played, r.wins, r.draws, r.losses, r.mp, r.gp, r.chess]);
      }
    }
    for (const r of champResult.standings) {
      rows.push(["Championship", state.champMode === "grandfinal" ? "Grand Final" : "Round Robin", r.rank, teamName(r.teamId), r.played, r.wins, r.draws, r.losses, r.mp, r.gp, r.chess]);
    }
    downloadCsv("standings.csv", rows);
  };

  const exportResults = () =>
    downloadCsv("match_results.csv", [
      ["Stage", "Round", "Team A", "Team B", "Chess A", "Chess B", "UNO A", "UNO B", "Total A", "Total B", "Winner"],
      ...done.map((m) => {
        const s = scoreMatch(m);
        return [
          m.stage === "champ" ? "Championship" : state.pods.find((p) => p.id === m.podId)?.name ?? "Pod",
          m.round, teamName(m.a), teamName(m.b), s.chessA, s.chessB, s.unoA, s.unoB, s.totalA, s.totalB,
          s.winner === "T" ? "Tie" : teamName(s.winner === "A" ? m.a : m.b),
        ];
      }),
    ]);

  const stats: [string, string | number][] = [
    ["Total participants", active.length],
    ["Teams formed", state.teams.length],
    [`Confirmed / Formed / Partial`, `${statuses.filter((s) => s === "Confirmed").length} / ${statuses.filter((s) => s === "Formed").length} / ${statuses.filter((s) => s === "Partial" || s === "Empty").length}`],
    ["Matches completed", done.length],
    ["Chess games played", chessGames],
    ["UNO games played", unoGames],
    ["Reserve players", active.filter((p) => p.pool === "reserve" && !state.teams.some((t) => t.playerIds.includes(p.id))).length],
    ["Champion", champResult.championId ? teamName(champResult.championId) : "—"],
  ];

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden p-0">
        <div className="bg-gradient-to-r from-blue-600/12 via-emerald-500/12 to-yellow-400/10 px-5 py-5">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-300">Reports</p>
          <h2 className="mt-1 text-2xl font-black uppercase tracking-[0.08em] text-white">Review outcomes and export data</h2>
        </div>
      </Card>

      <div className="no-print flex flex-wrap gap-2">
        <Btn variant="ghost" onClick={exportParticipants}>⬇ Participants CSV</Btn>
        <Btn variant="ghost" onClick={exportStandings}>⬇ Standings CSV</Btn>
        <Btn variant="ghost" onClick={exportResults}>⬇ Match Results CSV</Btn>
        <Btn variant="ghost" onClick={() => window.print()}>🖨 Print / Save as PDF</Btn>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {stats.map(([label, value]) => (
          <Card key={label} className="bg-slate-900/72 text-center">
            <div className="text-xl font-black text-white">{value}</div>
            <div className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">{label}</div>
          </Card>
        ))}
      </div>

      {/* Team win rates */}
      {done.length > 0 && (
        <Card>
          <SectionTitle>Team Win Rates (all completed matches)</SectionTitle>
          <div className="grid gap-2 md:grid-cols-2">
            {state.teams.map((t) => {
              const ms = done.filter((m) => m.a === t.id || m.b === t.id);
              const wins = ms.filter((m) => {
                const s = scoreMatch(m);
                return (s.winner === "A" && m.a === t.id) || (s.winner === "B" && m.b === t.id);
              }).length;
              const pct = ms.length ? Math.round((wins / ms.length) * 100) : 0;
              return (
                <div key={t.id} className="flex items-center gap-3 rounded-2xl border border-slate-200/8 bg-slate-900/45 px-4 py-3">
                  <span className="w-28 truncate text-sm font-semibold text-white sm:w-56">{t.name}</span>
                  <div className="h-3 flex-1 overflow-hidden rounded-full bg-slate-950">
                    <div className="h-full bg-emerald-400" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-20 text-right text-xs text-slate-400 sm:w-24">{wins}/{ms.length} · {pct}%</span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {/* Standings per pod */}
      <div className="grid gap-4 lg:grid-cols-2">
        {state.pods.map((pod) => (
          <Card key={pod.id}>
            <SectionTitle>{pod.name} — final standings</SectionTitle>
            <StandingsTable teamIds={pod.teamIds} matches={podMatches(pod, state.matches)} />
          </Card>
        ))}
        {state.champTeamIds.length > 0 && (
          <Card>
            <SectionTitle>Championship standings</SectionTitle>
            <StandingsTable teamIds={state.champTeamIds} matches={champMatches(state)} />
          </Card>
        )}
      </div>

      {/* Final ranking */}
      {state.stage === "completed" && (
        <Card>
          <SectionTitle>🏁 Final Ranking</SectionTitle>
          <ol className="space-y-1.5">
            {finalRanking.map((id, i) => (
              <li key={id} className="flex items-center gap-3 rounded-2xl border border-slate-200/8 bg-slate-900/60 px-4 py-3">
                <span className="w-8 text-lg font-black text-slate-400">{i + 1}</span>
                <span className="font-black uppercase tracking-[0.06em] text-white">{teamName(id)}</span>
                {i === 0 && <span>🏆</span>}
              </li>
            ))}
          </ol>
        </Card>
      )}
    </div>
  );
}
