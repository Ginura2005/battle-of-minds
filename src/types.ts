export type StaffRole =
  | "Registration Volunteer"
  | "Chess Volunteer"
  | "UNO Volunteer"
  | "Score Manager"
  | "Event Director";

export const STAFF_ROLES: StaffRole[] = [
  "Registration Volunteer",
  "Chess Volunteer",
  "UNO Volunteer",
  "Score Manager",
  "Event Director",
];

export type Experience = "None" | "Beginner" | "Intermediate" | "Advanced";
export const EXPERIENCE_LEVELS: Experience[] = ["None", "Beginner", "Intermediate", "Advanced"];

export type CheckinState = "none" | "in" | "absent";

export type PlayerRole = "Chess-1" | "Chess-2" | "UNO-1" | "UNO-2";
export const PLAYER_ROLES: PlayerRole[] = ["Chess-1", "Chess-2", "UNO-1", "UNO-2"];

export interface Participant {
  id: string;
  name: string;
  email: string;
  phone: string;
  org: string;
  chessExp: Experience;
  unoExp: Experience;
  dietary: string;
  emergency: string;
  /** Pool the participant sits in when NOT assigned to a team. */
  pool: "unassigned" | "reserve";
  checkin: CheckinState;
  /** Set when merged into another participant record (soft delete). */
  duplicateOf: string | null;
  /** Suspected duplicate of this participant id — pending organizer review. */
  flagged: string | null;
  notes: string;
  createdAt: number;
}

export interface Team {
  id: string;
  name: string;
  captainId: string | null;
  playerIds: string[]; // max = event.playersPerTeam
  roles: Record<string, PlayerRole>;
  notes: string;
}

export type TeamStatus = "Empty" | "Partial" | "Formed" | "Confirmed";

export type PodFormat = "rr" | "bo3";

export interface Pod {
  id: string;
  name: string; // "Pod A", "Pod B"...
  teamIds: string[];
  format: PodFormat;
}

/** Board / game outcome from Team A's perspective. */
export type Outcome = "A" | "D" | "B";

/** Built-in synced clock vs volunteer using their own timer app. */
export type ClockMode = "builtin" | "external";

/**
 * Dual chess clock state for one board.
 * Time is synced by storing remaining + startedAt (wall clock), not by
 * ticking Firestore every second — clients derive live display locally.
 */
export interface ChessClock {
  mode: ClockMode;
  initialMs: number;
  remainingA: number;
  remainingB: number;
  /** Whose clock is currently counting down. */
  active: "A" | "B" | null;
  running: boolean;
  /** Wall-clock ms when the active side started the current run. */
  startedAt: number | null;
  /** Side that flagged (ran out of time). */
  flagged: "A" | "B" | null;
}

export interface Match {
  id: string;
  stage: "pod" | "champ";
  podId: string | null;
  round: number;
  a: string; // team id
  b: string; // team id
  boards: (Outcome | null)[]; // 2 chess boards
  /** Per-board clocks — optional; tournament can proceed with external timers. */
  clocks: ChessClock[];
  unoWinner: "A" | "B" | null;
  status: "scheduled" | "inprogress" | "done";
  locked: boolean;
}

export interface AuditEntry {
  id: string;
  ts: number;
  actor: StaffRole;
  action: string;
  detail: string;
}

export type Stage = "setup" | "pods" | "championship" | "completed";
export type ChampMode = "rr" | "grandfinal";

export interface EventInfo {
  name: string;
  venue: string;
  date: string;
  playersPerTeam: number;
  registrationOpen: boolean;
  /** Config flag reserved for future placement-based UNO scoring (Gameplay.md §6). */
  unoPlacementScoring: boolean;
  checkinCutoffMinutes: number;
  /** Sudden-death minutes per player (Gameplay.md §5: 5, no increment). */
  chessMinutes: number;
  /** Increment in seconds (0 = sudden death). */
  chessIncrementSeconds: number;
}

export interface AppState {
  event: EventInfo;
  stage: Stage;
  participants: Participant[];
  teams: Team[];
  pods: Pod[];
  matches: Match[];
  champMode: ChampMode | null;
  champTeamIds: string[];
  /** Armageddon decider winners, keyed by pod id or "champ". */
  armageddon: Record<string, string>;
  audit: AuditEntry[];
}

let counter = 0;
export function uid(prefix: string): string {
  counter += 1;
  return `${prefix}_${Date.now().toString(36)}_${counter}_${Math.random().toString(36).slice(2, 7)}`;
}
