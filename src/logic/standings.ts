import type { Match, Pod } from "../types";
import { scoreMatch } from "./score";

export interface StandingRow {
  teamId: string;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  mp: number; // match points
  gp: number; // total game points (8-point match totals)
  chess: number; // chess points only
  rank: number;
  /** True when this row could not be separated from the next one by any tiebreaker. */
  tiedWithNext: boolean;
}

interface Acc {
  played: number; wins: number; draws: number; losses: number;
  mp: number; gp: number; chess: number;
}

/**
 * Standings with the exact tie-break priority from Gameplay.md §8/§10:
 * 1. Match Points
 * 2. Head-to-head (only between exactly 2 tied teams)
 * 3. Total Game Points
 * 4. Chess Points
 */
export function computeStandings(teamIds: string[], matches: Match[]): StandingRow[] {
  const acc = new Map<string, Acc>();
  for (const id of teamIds) {
    acc.set(id, { played: 0, wins: 0, draws: 0, losses: 0, mp: 0, gp: 0, chess: 0 });
  }
  const done = matches.filter((m) => m.status === "done" && acc.has(m.a) && acc.has(m.b));
  for (const m of done) {
    const s = scoreMatch(m);
    const a = acc.get(m.a)!;
    const b = acc.get(m.b)!;
    a.played += 1; b.played += 1;
    a.mp += s.mpA; b.mp += s.mpB;
    a.gp += s.totalA; b.gp += s.totalB;
    a.chess += s.chessA; b.chess += s.chessB;
    if (s.winner === "A") { a.wins += 1; b.losses += 1; }
    else if (s.winner === "B") { b.wins += 1; a.losses += 1; }
    else { a.draws += 1; b.draws += 1; }
  }

  const headToHeadMp = (x: string, y: string): [number, number] => {
    let mx = 0; let my = 0;
    for (const m of done) {
      if (m.a === x && m.b === y) { const s = scoreMatch(m); mx += s.mpA; my += s.mpB; }
      if (m.a === y && m.b === x) { const s = scoreMatch(m); my += s.mpA; mx += s.mpB; }
    }
    return [mx, my];
  };

  // Group by match points, then order inside each group.
  const rows = teamIds.map((teamId) => ({ teamId, ...acc.get(teamId)! }));
  rows.sort((r1, r2) => r2.mp - r1.mp);

  const ordered: (typeof rows[number] & { tiedWithNext: boolean })[] = [];
  let i = 0;
  while (i < rows.length) {
    let j = i;
    while (j < rows.length && rows[j].mp === rows[i].mp) j += 1;
    const group = rows.slice(i, j);
    if (group.length === 2) {
      // Head-to-head applies only between exactly 2 tied teams.
      const [h1, h2] = headToHeadMp(group[0].teamId, group[1].teamId);
      if (h1 !== h2) {
        if (h2 > h1) group.reverse();
        ordered.push({ ...group[0], tiedWithNext: false }, { ...group[1], tiedWithNext: false });
        i = j;
        continue;
      }
    }
    // 3+ tied (or h2h inconclusive): Total Game Points, then Chess Points.
    group.sort((r1, r2) => r2.gp - r1.gp || r2.chess - r1.chess);
    group.forEach((g, k) => {
      const next = group[k + 1];
      const tied = !!next && g.gp === next.gp && g.chess === next.chess;
      ordered.push({ ...g, tiedWithNext: tied });
    });
    i = j;
  }

  return ordered.map((r, idx) => ({ ...r, rank: idx + 1 }));
}

export type QualColor = "green" | "yellow" | "red";

/**
 * Qualification status per team in a pod, via remaining-fixture simulation.
 * Green = mathematically qualified, Red = eliminated, Yellow = still possible.
 * `winnersNeeded` is 1 for a normal pod.
 */
export function podQualification(pod: Pod, allMatches: Match[]): Record<string, QualColor> {
  const matches = allMatches.filter((m) => m.podId === pod.id);
  const colors: Record<string, QualColor> = {};

  if (pod.format === "bo3") {
    const done = matches.filter((m) => m.status === "done");
    const wins: Record<string, number> = {};
    for (const id of pod.teamIds) wins[id] = 0;
    for (const m of done) {
      const s = scoreMatch(m);
      if (s.winner === "A") wins[m.a] += 1;
      if (s.winner === "B") wins[m.b] += 1;
    }
    const [x, y] = pod.teamIds;
    if (wins[x] >= 2 || wins[y] >= 2) {
      colors[x] = wins[x] >= 2 ? "green" : "red";
      colors[y] = wins[y] >= 2 ? "green" : "red";
    } else if (done.length >= 3) {
      // Series over without 2 wins: decided by tiebreakers (or Armageddon).
      const winner = wins[x] > wins[y] ? x : wins[y] > wins[x] ? y : null;
      colors[x] = winner === null ? "yellow" : winner === x ? "green" : "red";
      colors[y] = winner === null ? "yellow" : winner === y ? "green" : "red";
    } else {
      colors[x] = "yellow";
      colors[y] = "yellow";
    }
    return colors;
  }

  const remaining = matches.filter((m) => m.status !== "done");
  if (remaining.length === 0) {
    const rows = computeStandings(pod.teamIds, matches);
    for (const r of rows) {
      colors[r.teamId] = r.rank === 1 && !r.tiedWithNext ? "green" : r.rank === 1 ? "yellow" : "red";
    }
    return colors;
  }

  // Enumerate every remaining outcome as a match-point allocation (2-0 / 1-1 / 0-2).
  const base = new Map<string, number>();
  const rows = computeStandings(pod.teamIds, matches);
  for (const r of rows) base.set(r.teamId, r.mp);

  const scenarios: Map<string, number>[] = [];
  const walk = (idx: number, mp: Map<string, number>) => {
    if (idx === remaining.length) { scenarios.push(new Map(mp)); return; }
    const m = remaining[idx];
    for (const [pa, pb] of [[2, 0], [1, 1], [0, 2]] as const) {
      mp.set(m.a, mp.get(m.a)! + pa);
      mp.set(m.b, mp.get(m.b)! + pb);
      walk(idx + 1, mp);
      mp.set(m.a, mp.get(m.a)! - pa);
      mp.set(m.b, mp.get(m.b)! - pb);
    }
  };
  walk(0, new Map(base));

  for (const teamId of pod.teamIds) {
    let alwaysStrictTop = true;
    let everAtLeastTied = false;
    for (const sc of scenarios) {
      const mine = sc.get(teamId)!;
      const others = pod.teamIds.filter((t) => t !== teamId).map((t) => sc.get(t)!);
      const maxOther = Math.max(...others);
      if (mine <= maxOther) alwaysStrictTop = false;
      if (mine >= maxOther) everAtLeastTied = true;
    }
    colors[teamId] = alwaysStrictTop ? "green" : everAtLeastTied ? "yellow" : "red";
  }
  return colors;
}
