import type { AppState, ChampMode, Participant, Team, TeamStatus } from "../types";
import { PLAYER_ROLES } from "../types";
import { podComplete, podMatches, podWinner } from "./pods";
import { computeStandings } from "./standings";

export function teamStatus(team: Team, playersPerTeam: number): TeamStatus {
  const n = team.playerIds.length;
  if (n === 0) return "Empty";
  if (n < playersPerTeam) return "Partial";
  const assigned = team.playerIds.map((p) => team.roles[p]).filter(Boolean);
  const rolesComplete =
    assigned.length === playersPerTeam &&
    PLAYER_ROLES.every((r) => assigned.includes(r));
  if (team.captainId && team.playerIds.includes(team.captainId) && rolesComplete) {
    return "Confirmed";
  }
  return "Formed";
}

export function activeParticipants(state: AppState): Participant[] {
  return state.participants.filter((p) => !p.duplicateOf);
}

export function participantTeam(state: AppState, pid: string): Team | undefined {
  return state.teams.find((t) => t.playerIds.includes(pid));
}

/**
 * Hard blockers that keep "Start Tournament" disabled — structural problems the
 * fixture generator cannot work around.
 */
export function startBlockers(state: AppState): string[] {
  const blockers: string[] = [];
  const teams = state.teams;

  const seen = new Map<string, string>();
  for (const t of teams) {
    for (const pid of t.playerIds) {
      if (seen.has(pid)) {
        const p = state.participants.find((x) => x.id === pid);
        blockers.push(`"${p?.name ?? pid}" is assigned to both ${seen.get(pid)} and ${t.name}`);
      }
      seen.set(pid, t.name);
    }
  }

  if (teams.length < 5 || teams.length > 9) {
    blockers.push(`Team count is ${teams.length} — adaptive format supports 5 to 9 teams`);
  }
  return blockers;
}

/**
 * Soft warnings — rosters can be filled after the tournament starts (Event
 * Director swaps players from Check-In), so these never block the start.
 */
export function startWarnings(state: AppState): string[] {
  const warnings: string[] = [];
  const ppt = state.event.playersPerTeam;
  const teams = state.teams;

  const partial = teams.filter((t) => ["Partial", "Empty"].includes(teamStatus(t, ppt)));
  const formed = teams.filter((t) => teamStatus(t, ppt) === "Formed");
  if (partial.length > 0) {
    warnings.push(
      `${partial.length} team(s) still Partial/Empty: ${partial.map((t) => t.name).join(", ")}`,
    );
  }
  if (formed.length > 0) {
    warnings.push(
      `${formed.length} team(s) missing captain/roles: ${formed.map((t) => t.name).join(", ")}`,
    );
  }

  for (const t of teams) {
    for (const pid of t.playerIds) {
      const p = state.participants.find((x) => x.id === pid);
      if (p?.checkin === "absent") {
        warnings.push(`"${p.name}" (${t.name}) is flagged Absent`);
      }
      if (p?.flagged) {
        warnings.push(`"${p?.name}" (${t.name}) has an unresolved duplicate flag`);
      }
    }
  }
  return warnings;
}

export interface ChampQualifiers {
  mode: ChampMode;
  teamIds: string[];
  /** Pods still needing an Armageddon decider to determine their winner. */
  armageddonPods: string[];
  ready: boolean;
}

/**
 * Championship qualification per Gameplay.md §12:
 * - 7-9 teams (3 pods): the 3 pod winners → round robin.
 * - 6 teams (2 pods): both winners + best runner-up → round robin.
 * - 5 teams (2 pods): both winners → Best-of-3 Grand Final.
 */
export function championshipQualifiers(state: AppState): ChampQualifiers {
  const totalTeams = state.pods.reduce((n, p) => n + p.teamIds.length, 0);
  const mode: ChampMode = totalTeams === 5 ? "grandfinal" : "rr";
  const allComplete = state.pods.every((p) => podComplete(p, state.matches));
  if (!allComplete) return { mode, teamIds: [], armageddonPods: [], ready: false };

  const winners: string[] = [];
  const armageddonPods: string[] = [];
  for (const pod of state.pods) {
    const w = podWinner(pod, state.matches) ?? state.armageddon[pod.id] ?? null;
    if (w) winners.push(w);
    else armageddonPods.push(pod.name);
  }

  let teamIds = winners;
  if (totalTeams === 6 && armageddonPods.length === 0) {
    // Best runner-up (rank 2 in each pod), ranked by MP → GP → Chess.
    const runners = state.pods
      .map((pod) => computeStandings(pod.teamIds, podMatches(pod, state.matches))[1])
      .filter(Boolean);
    runners.sort((r1, r2) => r2.mp - r1.mp || r2.gp - r1.gp || r2.chess - r1.chess);
    if (runners[0]) teamIds = [...winners, runners[0].teamId];
  }

  return { mode, teamIds, armageddonPods, ready: armageddonPods.length === 0 };
}
