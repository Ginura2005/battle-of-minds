import React, { createContext, useContext, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { doc, getDoc, onSnapshot, setDoc } from "firebase/firestore";
import type {
  AppState, CheckinState, EventInfo, Match, Outcome, Participant, PlayerRole, StaffRole, Team,
} from "./types";
import { uid } from "./types";
import { emptyState, seedSampleData, defaultMatchClocks } from "./logic/seed";
import { generatePods, bo3NeedsDecider } from "./logic/pods";
import { resultEntered, scoreMatch } from "./logic/score";
import { championshipQualifiers, startBlockers } from "./logic/teams";
import { championshipResult, grandFinalNeedsDecider, makeChampFixtures } from "./logic/champ";
import { db, ensureAuth, EVENT_DOC_PATH } from "./firebase";
import {
  detectFlag, initialMsFromMinutes, pauseClock, pressClock, resetClock, startClock, switchClockMode,
} from "./logic/clock";
import type { ClockMode } from "./types";

const STORAGE_KEY = "bom_state_v1";
const CLIENT_ID = (() => {
  const existing = sessionStorage.getItem("bom_client_id");
  if (existing) return existing;
  const id = `client_${Math.random().toString(36).slice(2)}_${Date.now().toString(36)}`;
  sessionStorage.setItem("bom_client_id", id);
  return id;
})();

export type SyncStatus = "connecting" | "synced" | "pending" | "offline" | "error";

interface CloudDoc {
  payload: string;
  updatedAt: number;
  updatedBy: string;
  schemaVersion: number;
}

// ---------- Permissions ----------

export type Perm =
  | "checkin"
  | "enterChess"
  | "enterUno"
  | "saveResult"
  | "editLocked"
  | "manageTeams"
  | "manageParticipants"
  | "director";

const PERMS: Record<StaffRole, Perm[]> = {
  "Registration Volunteer": ["checkin"],
  "Chess Volunteer": ["enterChess", "saveResult"],
  "UNO Volunteer": ["enterUno", "saveResult"],
  "Score Manager": ["checkin", "enterChess", "enterUno", "saveResult", "editLocked"],
  "Event Director": [
    "checkin", "enterChess", "enterUno", "saveResult", "editLocked",
    "manageTeams", "manageParticipants", "director",
  ],
};

export function can(role: StaffRole, perm: Perm): boolean {
  return PERMS[role].includes(perm);
}

// ---------- Actions ----------

export type NewParticipant = Pick<
  Participant,
  "name" | "email" | "phone" | "org" | "chessExp" | "unoExp" | "dietary" | "emergency"
>;

export type Action =
  | { type: "hydrate"; state: AppState }
  | { type: "loadSeed" }
  | { type: "resetAll" }
  | { type: "updateEvent"; patch: Partial<EventInfo> }
  | { type: "addParticipant"; data: NewParticipant; source: "public" | "manual" }
  | { type: "updateParticipant"; id: string; patch: Partial<Participant> }
  | { type: "resolveDuplicate"; id: string; resolution: "merge" | "keep" | "reserve" }
  | { type: "setCheckin"; id: string; checkin: CheckinState }
  | { type: "createTeam"; name: string }
  | { type: "deleteTeam"; id: string }
  | { type: "renameTeam"; id: string; name: string }
  | { type: "setCaptain"; teamId: string; pid: string | null }
  | { type: "setPlayerRole"; teamId: string; pid: string; role: PlayerRole }
  | { type: "addToTeam"; teamId: string; pid: string }
  | { type: "removeFromTeam"; teamId: string; pid: string }
  | { type: "swapPlayer"; teamId: string; outPid: string; inPid: string; note: string }
  | { type: "autoCreateTeams"; mode: "order" | "random" }
  | { type: "startTournament"; shuffle: boolean }
  | { type: "setBoard"; matchId: string; board: number; outcome: Outcome | null }
  | { type: "setUno"; matchId: string; winner: "A" | "B" | null }
  | { type: "saveResult"; matchId: string }
  | { type: "unlockMatch"; matchId: string }
  | { type: "startChampionship" }
  | { type: "recordArmageddon"; key: string; winnerId: string }
  | { type: "setClockMode"; matchId: string; board: number; mode: ClockMode }
  | { type: "clockStart"; matchId: string; board: number }
  | { type: "clockPress"; matchId: string; board: number }
  | { type: "clockPause"; matchId: string; board: number }
  | { type: "clockReset"; matchId: string; board: number }
  | { type: "clockFlag"; matchId: string; board: number };

interface Dispatched { action: Action; actor: StaffRole; }

/** Keep the audit trail bounded so the synced Firestore doc stays well under its 1MB limit. */
const AUDIT_CAP = 400;

function audit(state: AppState, actor: StaffRole, action: string, detail: string): AppState {
  return {
    ...state,
    audit: [{ id: uid("a"), ts: Date.now(), actor, action, detail }, ...state.audit].slice(0, AUDIT_CAP),
  };
}

function normName(s: string): string {
  return s.trim().toLowerCase().replace(/\s+/g, " ");
}
function normPhone(s: string): string {
  return s.replace(/\D/g, "");
}

function teamName(state: AppState, id: string | null): string {
  return state.teams.find((t) => t.id === id)?.name ?? "?";
}
function pName(state: AppState, id: string): string {
  return state.participants.find((p) => p.id === id)?.name ?? "?";
}

function updateTeam(state: AppState, teamId: string, fn: (t: Team) => Team): AppState {
  return { ...state, teams: state.teams.map((t) => (t.id === teamId ? fn(t) : t)) };
}
function updateParticipant(state: AppState, pid: string, fn: (p: Participant) => Participant): AppState {
  return { ...state, participants: state.participants.map((p) => (p.id === pid ? fn(p) : p)) };
}
function updateMatch(state: AppState, matchId: string, fn: (m: Match) => Match): AppState {
  return { ...state, matches: state.matches.map((m) => (m.id === matchId ? fn(m) : m)) };
}

/** Pull a participant out of whatever team they are on (also clears captain/role). */
function detach(state: AppState, pid: string): AppState {
  return {
    ...state,
    teams: state.teams.map((t) => {
      if (!t.playerIds.includes(pid)) return t;
      const roles = { ...t.roles };
      delete roles[pid];
      return {
        ...t,
        playerIds: t.playerIds.filter((x) => x !== pid),
        roles,
        captainId: t.captainId === pid ? null : t.captainId,
      };
    }),
  };
}

/** After any saved result: create best-of-3 deciders and advance stage if done. */
function postResult(state: AppState): AppState {
  let next = state;
  const mins = state.event.chessMinutes ?? 5;
  for (const pod of next.pods) {
    if (bo3NeedsDecider(pod, next.matches)) {
      const [x, y] = pod.teamIds;
      next = {
        ...next,
        matches: [...next.matches, {
          id: uid("m"), stage: "pod" as const, podId: pod.id, round: 3,
          a: x, b: y, boards: [null, null], clocks: defaultMatchClocks(mins), unoWinner: null,
          status: "scheduled" as const, locked: false,
        }],
      };
    }
  }
  if (grandFinalNeedsDecider(next)) {
    const [x, y] = next.champTeamIds;
    next = {
      ...next,
      matches: [...next.matches, {
        id: uid("m"), stage: "champ" as const, podId: null, round: 3,
        a: x, b: y, boards: [null, null], clocks: defaultMatchClocks(mins), unoWinner: null,
        status: "scheduled" as const, locked: false,
      }],
    };
  }
  if (next.stage === "championship" && championshipResult(next).complete) {
    next = { ...next, stage: "completed" };
  }
  return next;
}

function normalizeState(raw: AppState): AppState {
  const mins = raw.event?.chessMinutes ?? 5;
  return {
    ...raw,
    event: {
      ...raw.event,
      chessMinutes: raw.event?.chessMinutes ?? 5,
      chessIncrementSeconds: raw.event?.chessIncrementSeconds ?? 0,
    },
    matches: (raw.matches ?? []).map((m) => ({
      ...m,
      clocks: m.clocks?.length === 2 ? m.clocks : defaultMatchClocks(mins),
    })),
  };
}

function reducer(state: AppState, { action, actor }: Dispatched): AppState {
  switch (action.type) {
    case "hydrate":
      return normalizeState(action.state);

    case "loadSeed":
      return seedSampleData();

    case "resetAll":
      return audit(emptyState(), actor, "Event reset", "All data cleared");

    case "updateEvent":
      return { ...state, event: { ...state.event, ...action.patch } };

    case "addParticipant": {
      const p: Participant = {
        id: uid("p"),
        ...action.data,
        pool: "unassigned",
        checkin: "none",
        duplicateOf: null,
        flagged: null,
        notes: "",
        createdAt: Date.now(),
      };
      const dup = state.participants.find((x) => {
        if (x.duplicateOf) return false;
        if (normName(x.name) === normName(p.name)) return true;
        if (p.email && x.email && x.email.trim().toLowerCase() === p.email.trim().toLowerCase()) return true;
        if (p.phone && x.phone && normPhone(x.phone) === normPhone(p.phone)) return true;
        return false;
      });
      if (dup) p.flagged = dup.id;
      const next = { ...state, participants: [...state.participants, p] };
      return audit(
        next, actor,
        action.source === "public" ? "Registration (public form)" : "Registration (manual entry)",
        `${p.name} registered${dup ? ` — flagged as possible duplicate of ${dup.name}` : ""}`,
      );
    }

    case "updateParticipant":
      return updateParticipant(state, action.id, (p) => ({ ...p, ...action.patch }));

    case "resolveDuplicate": {
      const p = state.participants.find((x) => x.id === action.id);
      if (!p) return state;
      if (action.resolution === "keep") {
        return audit(
          updateParticipant(state, p.id, (x) => ({ ...x, flagged: null })),
          actor, "Duplicate resolved", `${p.name}: kept as separate participant`,
        );
      }
      if (action.resolution === "reserve") {
        return audit(
          updateParticipant(detach(state, p.id), p.id, (x) => ({
            ...x, flagged: null, pool: "reserve",
            notes: [x.notes, "Moved to Reserve during duplicate review"].filter(Boolean).join("; "),
          })),
          actor, "Duplicate resolved", `${p.name}: moved to Reserve pool`,
        );
      }
      // merge
      const targetName = p.flagged ? pName(state, p.flagged) : "?";
      let next = detach(state, p.id);
      next = updateParticipant(next, p.id, (x) => ({ ...x, duplicateOf: x.flagged, flagged: null }));
      if (p.flagged) {
        next = updateParticipant(next, p.flagged, (x) => ({
          ...x, notes: [x.notes, `Merged duplicate registration (${p.name})`].filter(Boolean).join("; "),
        }));
      }
      return audit(next, actor, "Duplicate merged", `${p.name} merged into ${targetName}`);
    }

    case "setCheckin": {
      const p = state.participants.find((x) => x.id === action.id);
      const label = action.checkin === "in" ? "Checked in" : action.checkin === "absent" ? "Marked absent" : "Check-in cleared";
      return audit(
        updateParticipant(state, action.id, (x) => ({ ...x, checkin: action.checkin })),
        actor, label, p?.name ?? action.id,
      );
    }

    case "createTeam": {
      const t: Team = { id: uid("t"), name: action.name, captainId: null, playerIds: [], roles: {}, notes: "" };
      return audit({ ...state, teams: [...state.teams, t] }, actor, "Team created", action.name);
    }

    case "deleteTeam": {
      const t = state.teams.find((x) => x.id === action.id);
      if (!t) return state;
      let next = state;
      for (const pid of t.playerIds) {
        next = updateParticipant(next, pid, (p) => ({ ...p, pool: "unassigned" }));
      }
      next = { ...next, teams: next.teams.filter((x) => x.id !== action.id) };
      return audit(next, actor, "Team deleted", `${t.name} (${t.playerIds.length} players returned to Unassigned)`);
    }

    case "renameTeam":
      return updateTeam(state, action.id, (t) => ({ ...t, name: action.name }));

    case "setCaptain": {
      const next = updateTeam(state, action.teamId, (t) => ({ ...t, captainId: action.pid }));
      return audit(next, actor, "Captain set",
        `${teamName(state, action.teamId)}: ${action.pid ? pName(state, action.pid) : "cleared"}`);
    }

    case "setPlayerRole":
      return updateTeam(state, action.teamId, (t) => ({
        ...t,
        roles: { ...t.roles, [action.pid]: action.role },
      }));

    case "addToTeam": {
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team || team.playerIds.includes(action.pid)) return state;
      if (team.playerIds.length >= state.event.playersPerTeam) return state;
      const fromPool = state.participants.find((p) => p.id === action.pid)?.pool;
      let next = detach(state, action.pid);
      next = updateTeam(next, action.teamId, (t) => ({ ...t, playerIds: [...t.playerIds, action.pid] }));
      return audit(next, actor, "Player assigned",
        `${pName(state, action.pid)} → ${team.name}${fromPool === "reserve" ? " (from Reserve pool)" : ""}`);
    }

    case "removeFromTeam": {
      // Per spec: removal returns the player to Unassigned, not Reserve.
      let next = detach(state, action.pid);
      next = updateParticipant(next, action.pid, (p) => ({ ...p, pool: "unassigned" }));
      return audit(next, actor, "Player removed",
        `${pName(state, action.pid)} removed from ${teamName(state, action.teamId)} → Unassigned`);
    }

    case "swapPlayer": {
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) return state;
      const role = team.roles[action.outPid];
      let next = detach(state, action.inPid);
      next = updateTeam(next, action.teamId, (t) => {
        const roles = { ...t.roles };
        delete roles[action.outPid];
        if (role) roles[action.inPid] = role;
        return {
          ...t,
          playerIds: t.playerIds.map((x) => (x === action.outPid ? action.inPid : x)),
          roles,
          captainId: t.captainId === action.outPid ? action.inPid : t.captainId,
        };
      });
      next = updateParticipant(next, action.outPid, (p) => ({ ...p, pool: "unassigned" }));
      return audit(next, actor, "Mid-event player swap",
        `${team.name}: ${pName(state, action.outPid)} ⇄ ${pName(state, action.inPid)}. Note: ${action.note || "—"}`);
    }

    case "autoCreateTeams": {
      const assigned = new Set(state.teams.flatMap((t) => t.playerIds));
      const pool = state.participants.filter(
        (p) => !p.duplicateOf && !p.flagged && p.pool === "unassigned" && !assigned.has(p.id),
      );
      pool.sort((a, b) => a.createdAt - b.createdAt);
      if (action.mode === "random") {
        for (let i = pool.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          [pool[i], pool[j]] = [pool[j], pool[i]];
        }
      }
      const ppt = state.event.playersPerTeam;
      const teams: Team[] = [];
      let n = state.teams.length;
      for (let i = 0; i < pool.length; i += ppt) {
        n += 1;
        teams.push({
          id: uid("t"),
          name: `Team ${n}`,
          captainId: null,
          playerIds: pool.slice(i, i + ppt).map((p) => p.id),
          roles: {},
          notes: "Auto-created",
        });
      }
      if (teams.length === 0) return state;
      return audit(
        { ...state, teams: [...state.teams, ...teams] },
        actor, "Auto-create teams",
        `${teams.length} team(s) created from ${pool.length} unassigned participant(s) (${action.mode} order)`,
      );
    }

    case "startTournament": {
      if (startBlockers(state).length > 0) return state;
      const gen = generatePods(state.teams.map((t) => t.id), action.shuffle, state.event.chessMinutes ?? 5);
      if (!gen) return state;
      const next: AppState = { ...state, pods: gen.pods, matches: gen.matches, stage: "pods" };
      const plan = gen.pods.map((p) => `${p.name}: ${p.teamIds.length} teams (${p.format === "bo3" ? "Best-of-3" : "Round Robin"})`).join(" · ");
      return audit(next, actor, "Tournament started", `${state.teams.length} teams → ${plan}`);
    }

    case "setBoard": {
      const m = state.matches.find((x) => x.id === action.matchId);
      if (!m || m.locked) return state;
      const mins = state.event.chessMinutes ?? 5;
      return updateMatch(state, action.matchId, (x) => {
        const boards = [...x.boards];
        boards[action.board] = action.outcome;
        const clocks = [...(x.clocks?.length === 2 ? x.clocks : defaultMatchClocks(mins))];
        // Freeze the board clock when a result is entered.
        if (action.outcome && clocks[action.board]?.mode === "builtin") {
          clocks[action.board] = pauseClock(clocks[action.board], Date.now());
        }
        return { ...x, boards, clocks, status: x.status === "scheduled" ? "inprogress" : x.status };
      });
    }

    case "setUno": {
      const m = state.matches.find((x) => x.id === action.matchId);
      if (!m || m.locked) return state;
      return updateMatch(state, action.matchId, (x) => ({
        ...x, unoWinner: action.winner, status: x.status === "scheduled" ? "inprogress" : x.status,
      }));
    }

    case "saveResult": {
      const m = state.matches.find((x) => x.id === action.matchId);
      if (!m || m.locked || !resultEntered(m)) return state;
      const s = scoreMatch(m);
      let next = updateMatch(state, action.matchId, (x) => ({ ...x, status: "done", locked: true }));
      next = audit(next, actor, "Result saved & locked",
        `${teamName(state, m.a)} ${s.totalA}–${s.totalB} ${teamName(state, m.b)} (chess ${s.chessA}–${s.chessB}, UNO ${s.unoA}–${s.unoB})`);
      return postResult(next);
    }

    case "unlockMatch": {
      const m = state.matches.find((x) => x.id === action.matchId);
      if (!m || !m.locked) return state;
      const s = scoreMatch(m);
      const next = updateMatch(state, action.matchId, (x) => ({ ...x, locked: false, status: "inprogress" }));
      return audit(next, actor, "Result unlocked for edit",
        `${teamName(state, m.a)} vs ${teamName(state, m.b)} — previous: ${s.totalA}–${s.totalB} (chess ${s.chessA}–${s.chessB}, UNO ${s.unoA}–${s.unoB})`);
    }

    case "startChampionship": {
      const q = championshipQualifiers(state);
      if (!q.ready || q.teamIds.length < 2) return state;
      const fixtures = makeChampFixtures(q.teamIds, q.mode, state.event.chessMinutes ?? 5);
      const next: AppState = {
        ...state,
        stage: "championship",
        champMode: q.mode,
        champTeamIds: q.teamIds,
        matches: [...state.matches, ...fixtures],
      };
      return audit(next, actor, "Championship started",
        `${q.mode === "grandfinal" ? "Best-of-3 Grand Final" : "Round Robin"}: ${q.teamIds.map((id) => teamName(state, id)).join(", ")}`);
    }

    case "recordArmageddon": {
      let next: AppState = { ...state, armageddon: { ...state.armageddon, [action.key]: action.winnerId } };
      next = audit(next, actor, "Armageddon result recorded",
        `${action.key === "champ" ? "Championship" : "Pod"} decider won by ${teamName(state, action.winnerId)}`);
      return postResult(next);
    }

    case "setClockMode": {
      const m = state.matches.find((x) => x.id === action.matchId);
      if (!m || m.locked) return state;
      const mins = state.event.chessMinutes ?? 5;
      const ms = initialMsFromMinutes(mins);
      return updateMatch(state, action.matchId, (x) => {
        const clocks = [...(x.clocks?.length === 2 ? x.clocks : defaultMatchClocks(mins))];
        clocks[action.board] = switchClockMode(clocks[action.board], action.mode, ms);
        return { ...x, clocks };
      });
    }

    case "clockStart":
    case "clockPress":
    case "clockPause":
    case "clockReset":
    case "clockFlag": {
      const m = state.matches.find((x) => x.id === action.matchId);
      if (!m || m.locked) return state;
      const mins = state.event.chessMinutes ?? 5;
      return updateMatch(state, action.matchId, (x) => {
        const clocks = [...(x.clocks?.length === 2 ? x.clocks : defaultMatchClocks(mins))];
        const cur = clocks[action.board];
        if (!cur || cur.mode !== "builtin") return x;
        const now = Date.now();
        let nextClock = cur;
        if (action.type === "clockStart") nextClock = startClock(cur, now);
        if (action.type === "clockPress") {
          const inc = (state.event.chessIncrementSeconds ?? 0) * 1000;
          nextClock = pressClock(cur, now, inc);
        }
        if (action.type === "clockPause") nextClock = pauseClock(cur, now);
        if (action.type === "clockReset") nextClock = resetClock(cur);
        if (action.type === "clockFlag") nextClock = detectFlag(cur, now);
        clocks[action.board] = nextClock;
        return {
          ...x,
          clocks,
          status: x.status === "scheduled" ? "inprogress" : x.status,
        };
      });
    }

    default:
      return state;
  }
}

// ---------- Context ----------

function loadLocalFallback(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return normalizeState(JSON.parse(raw) as AppState);
  } catch { /* corrupted storage — start fresh */ }
  return emptyState();
}

function parseCloudState(payload: string): AppState | null {
  try {
    return JSON.parse(payload) as AppState;
  } catch {
    return null;
  }
}

interface Ctx {
  state: AppState;
  role: StaffRole;
  setRole: (r: StaffRole) => void;
  act: (action: Action) => void;
  can: (perm: Perm) => boolean;
  syncStatus: SyncStatus;
}

const StoreContext = createContext<Ctx | null>(null);
const eventRef = doc(db, EVENT_DOC_PATH.collection, EVENT_DOC_PATH.id);

/** Coalesce bursts of edits; clocks still feel ok across devices. */
const CLOUD_DEBOUNCE_MS = 1200;

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, dispatch] = useReducer(reducer, undefined, loadLocalFallback);
  const [role, setRoleState] = useState<StaffRole>(() =>
    (sessionStorage.getItem("bom_role") as StaffRole) || "Event Director");
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("connecting");

  const readyRef = useRef(false);
  const applyingRemoteRef = useRef(false);
  const lastWrittenRef = useRef(0);
  /** Last payload successfully loaded from or written to Firestore — skip no-op writes. */
  const lastCloudPayloadRef = useRef("");
  const writeTimerRef = useRef<number | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const setRole = (r: StaffRole) => {
    sessionStorage.setItem("bom_role", r);
    setRoleState(r);
  };

  const applyRemote = (data: CloudDoc) => {
    const remote = parseCloudState(data.payload);
    if (!remote) return;
    const normalized = normalizeState(remote);
    const payload = JSON.stringify(normalized);
    // Same content we already have — only advance the watermark.
    if (payload === lastCloudPayloadRef.current) {
      lastWrittenRef.current = Math.max(lastWrittenRef.current, data.updatedAt ?? 0);
      return;
    }
    applyingRemoteRef.current = true;
    dispatch({ action: { type: "hydrate", state: normalized }, actor: "Event Director" });
    lastCloudPayloadRef.current = payload;
    lastWrittenRef.current = data.updatedAt ?? 0;
    localStorage.setItem(STORAGE_KEY, payload);
    // Keep the flag true until after React commits, so the write effect skips this echo.
    queueMicrotask(() => {
      applyingRemoteRef.current = false;
    });
  };

  // Boot: auth → load cloud → subscribe (ignore our own writes to stop echo loops).
  useEffect(() => {
    let unsub = () => {};
    let cancelled = false;

    (async () => {
      try {
        await ensureAuth();
        if (cancelled) return;

        const snap = await getDoc(eventRef);
        if (cancelled) return;

        if (snap.exists()) {
          applyRemote(snap.data() as CloudDoc);
        } else {
          const seed = seedSampleData();
          const payload = JSON.stringify(seed);
          applyingRemoteRef.current = true;
          dispatch({ action: { type: "hydrate", state: seed }, actor: "Event Director" });
          const updatedAt = Date.now();
          await setDoc(eventRef, {
            payload,
            updatedAt,
            updatedBy: CLIENT_ID,
            schemaVersion: 1,
          } satisfies CloudDoc);
          lastCloudPayloadRef.current = payload;
          lastWrittenRef.current = updatedAt;
          localStorage.setItem(STORAGE_KEY, payload);
          queueMicrotask(() => { applyingRemoteRef.current = false; });
        }

        readyRef.current = true;
        setSyncStatus(navigator.onLine ? "synced" : "offline");

        unsub = onSnapshot(eventRef, (docSnap) => {
          if (!docSnap.exists()) return;
          const data = docSnap.data() as CloudDoc;

          // Never re-apply our own writes — that caused Syncing ⇄ Cloud synced churn + quota burn.
          if (data.updatedBy === CLIENT_ID) {
            lastWrittenRef.current = Math.max(lastWrittenRef.current, data.updatedAt ?? 0);
            if (typeof data.payload === "string" && data.payload.length > 0) {
              lastCloudPayloadRef.current = data.payload;
            }
            return;
          }

          if ((data.updatedAt ?? 0) <= lastWrittenRef.current) return;
          applyRemote(data);
          setSyncStatus(navigator.onLine ? "synced" : "offline");
        }, () => setSyncStatus("error"));
      } catch {
        readyRef.current = true;
        setSyncStatus("offline");
      }
    })();

    const onOnline = () => setSyncStatus((s) => (s === "offline" ? "synced" : s));
    const onOffline = () => setSyncStatus("offline");
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      cancelled = true;
      unsub();
      if (writeTimerRef.current) window.clearTimeout(writeTimerRef.current);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  // Local backup immediately; cloud write only when payload actually changed (debounced).
  useEffect(() => {
    if (!readyRef.current || applyingRemoteRef.current) return;

    const payload = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, payload);

    if (payload === lastCloudPayloadRef.current) return;

    if (writeTimerRef.current) window.clearTimeout(writeTimerRef.current);
    writeTimerRef.current = window.setTimeout(async () => {
      writeTimerRef.current = null;
      if (applyingRemoteRef.current) return;

      const latest = JSON.stringify(stateRef.current);
      if (latest === lastCloudPayloadRef.current) return;

      // Only flash "Syncing" when a real write is about to happen.
      setSyncStatus(navigator.onLine ? "pending" : "offline");
      const updatedAt = Date.now();
      try {
        await setDoc(eventRef, {
          payload: latest,
          updatedAt,
          updatedBy: CLIENT_ID,
          schemaVersion: 1,
        } satisfies CloudDoc);
        lastCloudPayloadRef.current = latest;
        lastWrittenRef.current = updatedAt;
        setSyncStatus(navigator.onLine ? "synced" : "offline");
      } catch {
        setSyncStatus("offline");
      }
    }, CLOUD_DEBOUNCE_MS);
  }, [state]);

  const ctx = useMemo<Ctx>(() => ({
    state,
    role,
    setRole,
    act: (action) => dispatch({ action, actor: role }),
    can: (perm) => can(role, perm),
    syncStatus,
  }), [state, role, syncStatus]);

  return <StoreContext.Provider value={ctx}>{children}</StoreContext.Provider>;
}

export function useStore(): Ctx {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore outside provider");
  return ctx;
}
