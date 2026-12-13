import type { AppState, Match, Participant, PlayerRole, Team } from "../types";
import { uid } from "../types";
import { DEFAULT_CHESS_MINUTES, initialMsFromMinutes, makeClock } from "./clock";

/** Default empty state for a brand-new event. */
export function emptyState(): AppState {
  return {
    event: {
      name: "UNO × Chess: Battle of Minds",
      venue: "",
      date: new Date().toISOString().slice(0, 10),
      playersPerTeam: 4,
      registrationOpen: true,
      unoPlacementScoring: false,
      checkinCutoffMinutes: 15,
      chessMinutes: DEFAULT_CHESS_MINUTES,
      chessIncrementSeconds: 0,
    },
    stage: "setup",
    participants: [],
    teams: [],
    pods: [],
    matches: [],
    champMode: null,
    champTeamIds: [],
    armageddon: {},
    audit: [],
  };
}

export function defaultMatchClocks(chessMinutes = DEFAULT_CHESS_MINUTES): Match["clocks"] {
  const ms = initialMsFromMinutes(chessMinutes);
  // Default to external so boards can use their own apps without touching the built-in clock.
  return [makeClock(ms, "external"), makeClock(ms, "external")];
}

interface SeedTeam {
  name: string;
  captain: string | null;
  players: string[];
  notes: string;
}

// Made-up sample data so the app can be tried without a real registration
// list. Seven teams and three reserves gives the 8-slot pod plan something
// to work with once a walk-in team is added.
const SAMPLE_PLAYERS = (team: string) =>
  [1, 2, 3, 4].map((n) => `${team} Player ${n}`);

const SEED_TEAMS: SeedTeam[] = [
  "Alpha", "Bravo", "Charlie", "Delta", "Echo", "Foxtrot", "Golf",
].map((name) => ({
  name: `Team ${name}`,
  captain: `${name} Player 1`,
  players: SAMPLE_PLAYERS(name),
  notes: "",
}));

const SEED_RESERVES: [string, string][] = [
  ["Reserve Player 1", "Sample reserve"],
  ["Reserve Player 2", "Sample reserve"],
  ["Reserve Player 3", "Sample reserve"],
];

const SLOT_ROLES: PlayerRole[] = ["Chess-1", "Chess-2", "UNO-1", "UNO-2"];

function mkParticipant(name: string, pool: "unassigned" | "reserve", notes = ""): Participant {
  return {
    id: uid("p"),
    name,
    email: "",
    phone: "",
    org: "",
    chessExp: "Beginner",
    unoExp: "Beginner",
    dietary: "",
    emergency: "",
    pool,
    checkin: "none",
    duplicateOf: null,
    flagged: null,
    notes,
    createdAt: Date.now(),
  };
}

/** Seeds the app with made-up sample data (7 teams + 3 reserves). */
export function seedSampleData(): AppState {
  const state = emptyState();
  state.event.name = "UNO × Chess: Battle of Minds";

  for (const st of SEED_TEAMS) {
    const team: Team = {
      id: uid("t"),
      name: st.name,
      captainId: null,
      playerIds: [],
      roles: {},
      notes: st.notes,
    };
    st.players.forEach((name, idx) => {
      const p = mkParticipant(name, "unassigned");
      state.participants.push(p);
      team.playerIds.push(p.id);
      team.roles[p.id] = SLOT_ROLES[idx];
      if (st.captain && name === st.captain) team.captainId = p.id;
    });
    state.teams.push(team);
  }

  for (const [name, notes] of SEED_RESERVES) {
    state.participants.push(mkParticipant(name, "reserve", notes));
  }

  state.audit.push({
    id: uid("a"),
    ts: Date.now(),
    actor: "Event Director",
    action: "Seed data loaded",
    detail: "Loaded sample data: 7 teams, 3 reserve players",
  });
  return state;
}
