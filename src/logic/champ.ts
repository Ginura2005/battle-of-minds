import type { AppState, Match } from "../types";
import { uid } from "../types";
import { scoreMatch } from "./score";
import { computeStandings, type StandingRow } from "./standings";
import { defaultMatchClocks } from "./seed";

export function champMatches(state: AppState): Match[] {
  return state.matches.filter((m) => m.stage === "champ");
}

export function makeChampFixtures(teamIds: string[], mode: "rr" | "grandfinal", chessMinutes = 5): Match[] {
  const mk = (a: string, b: string, round: number): Match => ({
    id: uid("m"),
    stage: "champ",
    podId: null,
    round,
    a,
    b,
    boards: [null, null],
    clocks: defaultMatchClocks(chessMinutes),
    unoWinner: null,
    status: "scheduled",
    locked: false,
  });
  if (mode === "grandfinal") {
    return [mk(teamIds[0], teamIds[1], 1), mk(teamIds[1], teamIds[0], 2)];
  }
  const out: Match[] = [];
  let round = 1;
  for (let i = 0; i < teamIds.length; i++) {
    for (let j = i + 1; j < teamIds.length; j++) {
      out.push(mk(teamIds[i], teamIds[j], round));
      round += 1;
    }
  }
  return out;
}

function grandFinalWins(state: AppState): Record<string, number> {
  const wins: Record<string, number> = {};
  for (const id of state.champTeamIds) wins[id] = 0;
  for (const m of champMatches(state)) {
    if (m.status !== "done") continue;
    const s = scoreMatch(m);
    if (s.winner === "A") wins[m.a] += 1;
    if (s.winner === "B") wins[m.b] += 1;
  }
  return wins;
}

/** True when the grand final needs a game 3 that has not been created yet. */
export function grandFinalNeedsDecider(state: AppState): boolean {
  if (state.champMode !== "grandfinal") return false;
  const ms = champMatches(state);
  if (ms.length >= 3 || !ms.every((m) => m.status === "done") || ms.length === 0) return false;
  return !Object.values(grandFinalWins(state)).some((w) => w >= 2);
}

export interface ChampResult {
  complete: boolean;
  championId: string | null;
  /** Armageddon required between these teams to decide the title. */
  armageddonBetween: string[] | null;
  standings: StandingRow[];
}

export function championshipResult(state: AppState): ChampResult {
  const ms = champMatches(state);
  const standings = computeStandings(state.champTeamIds, ms);
  const empty: ChampResult = { complete: false, championId: null, armageddonBetween: null, standings };
  if (state.champTeamIds.length === 0 || ms.length === 0) return empty;
  if (!ms.every((m) => m.status === "done")) return empty;

  const recorded = state.armageddon["champ"] ?? null;

  if (state.champMode === "grandfinal") {
    const wins = grandFinalWins(state);
    const [x, y] = state.champTeamIds;
    if (wins[x] >= 2 || wins[y] >= 2) {
      return { complete: true, championId: wins[x] >= 2 ? x : y, armageddonBetween: null, standings };
    }
    if (ms.length < 3) return empty; // decider pending creation
    if (wins[x] !== wins[y]) {
      return { complete: true, championId: wins[x] > wins[y] ? x : y, armageddonBetween: null, standings };
    }
    const top = standings[0];
    if (top && !top.tiedWithNext) {
      return { complete: true, championId: top.teamId, armageddonBetween: null, standings };
    }
    if (recorded) return { complete: true, championId: recorded, armageddonBetween: null, standings };
    return { complete: false, championId: null, armageddonBetween: [x, y], standings };
  }

  // Round robin championship.
  const top = standings[0];
  if (top && !top.tiedWithNext) {
    return { complete: true, championId: top.teamId, armageddonBetween: null, standings };
  }
  if (recorded) return { complete: true, championId: recorded, armageddonBetween: null, standings };
  const tied = standings.filter((r) => r.rank <= 2 && (r.rank === 1 || standings[0].tiedWithNext)).map((r) => r.teamId);
  return { complete: false, championId: null, armageddonBetween: tied.slice(0, 2), standings };
}
