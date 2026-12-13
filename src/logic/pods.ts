import type { Match, Pod } from "../types";
import { uid } from "../types";
import { scoreMatch } from "./score";
import { computeStandings } from "./standings";
import { defaultMatchClocks } from "./seed";

/**
 * Adaptive pod plan, exactly per Gameplay.md §12.
 * Returns pod sizes, or null when the team count is unsupported.
 */
export function podPlan(teamCount: number): number[] | null {
  switch (teamCount) {
    case 9: return [3, 3, 3];
    case 8: return [3, 3, 2];
    case 7: return [3, 2, 2];
    case 6: return [3, 3];
    case 5: return [3, 2];
    default: return null;
  }
}

const POD_NAMES = ["Pod A", "Pod B", "Pod C", "Pod D"];

export function generatePods(
  teamIds: string[],
  shuffle: boolean,
  chessMinutes = 5,
): { pods: Pod[]; matches: Match[] } | null {
  const plan = podPlan(teamIds.length);
  if (!plan) return null;

  const order = [...teamIds];
  if (shuffle) {
    for (let i = order.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [order[i], order[j]] = [order[j], order[i]];
    }
  }

  const pods: Pod[] = [];
  const matches: Match[] = [];
  let cursor = 0;
  plan.forEach((size, idx) => {
    const podTeams = order.slice(cursor, cursor + size);
    cursor += size;
    const pod: Pod = {
      id: uid("pod"),
      name: POD_NAMES[idx],
      teamIds: podTeams,
      format: size === 2 ? "bo3" : "rr",
    };
    pods.push(pod);
    matches.push(...generateFixtures(pod, "pod", chessMinutes));
  });
  return { pods, matches };
}

/** Round robin fixtures for a pod, or the first 2 games of a best-of-3. */
export function generateFixtures(pod: Pod, stage: "pod" | "champ", chessMinutes = 5): Match[] {
  const t = pod.teamIds;
  const mk = (a: string, b: string, round: number): Match => ({
    id: uid("m"),
    stage,
    podId: pod.id,
    round,
    a,
    b,
    boards: [null, null],
    clocks: defaultMatchClocks(chessMinutes),
    unoWinner: null,
    status: "scheduled",
    locked: false,
  });
  if (pod.format === "bo3") {
    // Game 3 is created on demand only if the series is undecided after 2 games.
    return [mk(t[0], t[1], 1), mk(t[1], t[0], 2)];
  }
  // Round robin: with 3 teams, one team rests each round.
  const fixtures: Match[] = [];
  let round = 1;
  for (let i = 0; i < t.length; i++) {
    for (let j = i + 1; j < t.length; j++) {
      fixtures.push(mk(t[i], t[j], round));
      round += 1;
    }
  }
  return fixtures;
}

export function podMatches(pod: Pod, matches: Match[]): Match[] {
  return matches.filter((m) => m.podId === pod.id);
}

/** Series wins per team for a best-of-3 pod (a drawn game counts for neither). */
export function seriesWins(pod: Pod, matches: Match[]): Record<string, number> {
  const wins: Record<string, number> = {};
  for (const id of pod.teamIds) wins[id] = 0;
  for (const m of podMatches(pod, matches)) {
    if (m.status !== "done") continue;
    const s = scoreMatch(m);
    if (s.winner === "A") wins[m.a] += 1;
    if (s.winner === "B") wins[m.b] += 1;
  }
  return wins;
}

export function bo3Decided(pod: Pod, matches: Match[]): boolean {
  return Object.values(seriesWins(pod, matches)).some((w) => w >= 2);
}

/** True when a best-of-3 pod has finished games 1 & 2 undecided and has no game 3 yet. */
export function bo3NeedsDecider(pod: Pod, matches: Match[]): boolean {
  if (pod.format !== "bo3") return false;
  const ms = podMatches(pod, matches);
  if (ms.length >= 3) return false;
  if (!ms.every((m) => m.status === "done")) return false;
  return !bo3Decided(pod, matches);
}

export function podComplete(pod: Pod, matches: Match[]): boolean {
  const ms = podMatches(pod, matches);
  if (pod.format === "rr") return ms.length > 0 && ms.every((m) => m.status === "done");
  // Best-of-3: complete once someone has 2 series wins, or all 3 games are done.
  if (!ms.every((m) => m.status === "done")) return false;
  return bo3Decided(pod, matches) || ms.length >= 3;
}

/**
 * Pod winner. For best-of-3: 2 series wins, else more series wins, else
 * total game points, else chess points. Returns null if genuinely tied
 * (Armageddon required) or the pod is not complete.
 */
export function podWinner(pod: Pod, matches: Match[]): string | null {
  if (!podComplete(pod, matches)) return null;
  if (pod.format === "rr") {
    const rows = computeStandings(pod.teamIds, podMatches(pod, matches));
    return rows[0]?.tiedWithNext ? null : rows[0]?.teamId ?? null;
  }
  const [x, y] = pod.teamIds;
  const wins = seriesWins(pod, matches);
  if (wins[x] !== wins[y]) return wins[x] > wins[y] ? x : y;
  const rows = computeStandings(pod.teamIds, podMatches(pod, matches));
  return rows[0]?.tiedWithNext ? null : rows[0]?.teamId ?? null;
}
