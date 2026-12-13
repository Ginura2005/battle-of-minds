/**
 * Validation for the highest-risk pieces (spec build-order step 4):
 * adaptive pod generation for 5-9 teams, match scoring, tie-breaks,
 * best-of-3 deciders and championship qualification.
 *
 * Run with: npm test
 */
import { podPlan, generatePods, bo3NeedsDecider, podWinner } from "../src/logic/pods";
import { scoreMatch } from "../src/logic/score";
import { computeStandings, podQualification } from "../src/logic/standings";
import { championshipQualifiers } from "../src/logic/teams";
import type { AppState, Match, Outcome, Pod } from "../src/types";
import { emptyState, defaultMatchClocks } from "../src/logic/seed";
import { makeClock, pressClock, startClock, settleClock, liveRemaining, detectFlag } from "../src/logic/clock";

let passed = 0;
let failed = 0;
function check(name: string, cond: boolean, extra = "") {
  if (cond) { passed += 1; console.log(`  PASS  ${name}`); }
  else { failed += 1; console.error(`  FAIL  ${name} ${extra}`); }
}

function doneMatch(a: string, b: string, boards: Outcome[], uno: "A" | "B", podId: string | null = null, stage: "pod" | "champ" = "pod", round = 1): Match {
  return {
    id: `m_${a}_${b}_${Math.random()}`, stage, podId, round, a, b, boards,
    clocks: defaultMatchClocks(5),
    unoWinner: uno, status: "done", locked: true,
  };
}

console.log("\n== Adaptive pod plan (Gameplay.md §12) ==");
check("9 teams → 3/3/3", JSON.stringify(podPlan(9)) === "[3,3,3]");
check("8 teams → 3/3/2", JSON.stringify(podPlan(8)) === "[3,3,2]");
check("7 teams → 3/2/2", JSON.stringify(podPlan(7)) === "[3,2,2]");
check("6 teams → 3/3", JSON.stringify(podPlan(6)) === "[3,3]");
check("5 teams → 3/2", JSON.stringify(podPlan(5)) === "[3,2]");
check("4 teams unsupported", podPlan(4) === null);
check("10 teams unsupported", podPlan(10) === null);

console.log("\n== 8-team generation (8-team scenario) ==");
const teams8 = ["t1", "t2", "t3", "t4", "t5", "t6", "t7", "t8"];
const gen8 = generatePods(teams8, false)!;
check("3 pods generated", gen8.pods.length === 3);
check("pod sizes 3/3/2", JSON.stringify(gen8.pods.map((p) => p.teamIds.length)) === "[3,3,2]");
check("2-team pod is Best-of-3", gen8.pods[2].format === "bo3");
check("3-team pods are Round Robin", gen8.pods[0].format === "rr" && gen8.pods[1].format === "rr");
const rrFixtures = gen8.matches.filter((m) => m.podId === gen8.pods[0].id);
check("RR pod has 3 fixtures (everyone plays everyone)", rrFixtures.length === 3);
const bo3Fixtures = gen8.matches.filter((m) => m.podId === gen8.pods[2].id);
check("Bo3 pod starts with 2 fixtures (game 3 on demand)", bo3Fixtures.length === 2);
check("all 8 teams placed exactly once", new Set(gen8.pods.flatMap((p) => p.teamIds)).size === 8);

console.log("\n== Match scoring (Gameplay.md §7 example) ==");
// Alpha: board1 win (2), board2 loss... example says chess 3-1: win + draw. UNO to Alpha.
const ex = doneMatch("alpha", "bravo", ["A", "D"], "A");
const s = scoreMatch(ex);
check("chess 3–1", s.chessA === 3 && s.chessB === 1);
check("UNO 4–0", s.unoA === 4 && s.unoB === 0);
check("total 7–1", s.totalA === 7 && s.totalB === 1);
check("match points 2–0", s.mpA === 2 && s.mpB === 0);
const tied = scoreMatch(doneMatch("x", "y", ["A", "B"], "B")); // chess 2-2, uno 0-4 → 2-6? no: A wins b1 (2-0), B wins b2 (0-2) => 2-2; uno B → 2-6. Let me use draw/draw + uno... 
// A drawn match: chess 2-2 via two draws, and... UNO always gives 4. Totals tie at 4-4 when chess is 0-4 and uno 4-0.
const tie2 = scoreMatch(doneMatch("x", "y", ["B", "B"], "A"));
check("4–4 tie gives 1–1 match points", tie2.totalA === 4 && tie2.totalB === 4 && tie2.mpA === 1 && tie2.mpB === 1);

console.log("\n== Standings & tie-breaks ==");
// Pod of 3: T1 beats T2, T2 beats T3, T3 beats T1 → 3-way tie on MP (2 each), broken by GP then chess.
const m1 = doneMatch("T1", "T2", ["A", "A"], "A"); // T1 8-0
const m2 = doneMatch("T2", "T3", ["A", "A"], "B"); // T2 4, T3 4 → T2 wins? totals 4-4 tie! adjust: uno A → T2 8-0.
const m2b = doneMatch("T2", "T3", ["A", "D"], "A"); // T2 7-1
const m3 = doneMatch("T3", "T1", ["A", "D"], "A"); // T3 7-1
const rows = computeStandings(["T1", "T2", "T3"], [m1, m2b, m3]);
check("3-way MP tie broken by total game points", rows[0].teamId === "T1" && rows[0].gp === 9, JSON.stringify(rows));
// Exactly 2 teams tied on MP: T1 beat T2 head-to-head 5-3, but T2 has MORE
// game points (crushed T3 8-0). Head-to-head must take priority over GP.
const h1 = doneMatch("T1", "T2", ["B", "D"], "A"); // chess 1-3, uno 4-0 → T1 wins 5-3
const h2 = doneMatch("T2", "T3", ["A", "A"], "A"); // T2 wins 8-0
const rows2 = computeStandings(["T1", "T2", "T3"], [h1, h2]);
check("2-way tie broken by head-to-head before game points",
  rows2[0].teamId === "T1" && rows2[1].teamId === "T2" && rows2[0].mp === rows2[1].mp && rows2[1].gp > rows2[0].gp,
  JSON.stringify(rows2.map((r) => [r.teamId, r.mp, r.gp])));

console.log("\n== Qualification simulation colors ==");
const pod: Pod = { id: "P", name: "Pod A", teamIds: ["T1", "T2", "T3"], format: "rr" };
const q1 = podQualification(pod, [
  { ...doneMatch("T1", "T2", ["A", "A"], "A", "P") },
  { ...doneMatch("T1", "T3", ["A", "A"], "A", "P") },
  { id: "rem", stage: "pod", podId: "P", round: 3, a: "T2", b: "T3", boards: [null, null], clocks: defaultMatchClocks(5), unoWinner: null, status: "scheduled", locked: false },
]);
check("T1 (2 wins, 4 MP) mathematically qualified", q1["T1"] === "green", JSON.stringify(q1));
check("T2/T3 (max 2 MP possible) eliminated", q1["T2"] === "red" && q1["T3"] === "red", JSON.stringify(q1));

console.log("\n== Best-of-3 decider ==");
const bo3Pod: Pod = { id: "B", name: "Pod C", teamIds: ["X", "Y"], format: "bo3" };
const split = [
  doneMatch("X", "Y", ["A", "A"], "A", "B", "pod", 1), // X wins game 1
  doneMatch("Y", "X", ["A", "A"], "A", "B", "pod", 2), // Y wins game 2
];
check("1–1 series needs a game 3", bo3NeedsDecider(bo3Pod, split));
const swept = [
  doneMatch("X", "Y", ["A", "A"], "A", "B", "pod", 1),
  doneMatch("X", "Y", ["A", "A"], "A", "B", "pod", 2),
];
check("2–0 sweep needs no game 3", !bo3NeedsDecider(bo3Pod, swept));
check("2–0 sweep winner is X", podWinner(bo3Pod, swept) === "X");

console.log("\n== Championship qualification modes ==");
function stateWithPods(sizes: number[], winners: string[][]): AppState {
  const st = emptyState();
  let n = 0;
  st.pods = sizes.map((size, i) => {
    const ids = Array.from({ length: size }, () => `q${++n}`);
    return { id: `pod${i}`, name: `Pod ${i}`, teamIds: ids, format: size === 2 ? "bo3" : "rr" } as Pod;
  });
  st.teams = st.pods.flatMap((p) => p.teamIds.map((id) => ({ id, name: id, captainId: null, playerIds: [], roles: {}, notes: "" })));
  // Make the first team of each pod win everything.
  for (const p of st.pods) {
    const [w, ...rest] = p.teamIds;
    if (p.format === "bo3") {
      st.matches.push(doneMatch(w, rest[0], ["A", "A"], "A", p.id, "pod", 1));
      st.matches.push(doneMatch(w, rest[0], ["A", "A"], "A", p.id, "pod", 2));
    } else {
      st.matches.push(doneMatch(w, rest[0], ["A", "A"], "A", p.id, "pod", 1));
      st.matches.push(doneMatch(w, rest[1], ["A", "A"], "A", p.id, "pod", 2));
      st.matches.push(doneMatch(rest[0], rest[1], ["A", "D"], "A", p.id, "pod", 3)); // rest[0] is runner-up, 7 GP
    }
  }
  return st;
}
const q5 = championshipQualifiers(stateWithPods([3, 2], []));
check("5 teams → Best-of-3 Grand Final between 2 pod winners", q5.mode === "grandfinal" && q5.teamIds.length === 2 && q5.ready);
const st6 = stateWithPods([3, 3], []);
const q6 = championshipQualifiers(st6);
check("6 teams → 2 winners + best runner-up (3 qualifiers, RR)", q6.mode === "rr" && q6.teamIds.length === 3 && q6.ready, JSON.stringify(q6));
const q8 = championshipQualifiers(stateWithPods([3, 3, 2], []));
check("8 teams → 3 pod winners, RR championship", q8.mode === "rr" && q8.teamIds.length === 3 && q8.ready);

console.log("\n== Chess clock (5+0 sudden death) ==");
{
  const t0 = 1_000_000;
  let c = makeClock(300_000, "builtin");
  c = startClock(c, t0);
  check("start begins on side A", c.running && c.active === "A" && c.startedAt === t0);
  c = pressClock(c, t0 + 12_000); // A used 12s
  check("press settles A and starts B", c.active === "B" && c.remainingA === 288_000 && c.running);
  c = pressClock(c, t0 + 12_000 + 5_000); // B used 5s
  check("press settles B and starts A", c.active === "A" && c.remainingB === 295_000);
  const live = liveRemaining(c, "A", t0 + 12_000 + 5_000 + 3_000);
  check("live remaining accounts for wall clock", live === 285_000);
  // Flag: leave A with 2s then wait past it
  c = { ...c, remainingA: 2_000, startedAt: t0 + 100_000, active: "A", running: true };
  const flagged = detectFlag(c, t0 + 100_000 + 3_000);
  check("flag detects side A timeout", flagged.flagged === "A" && !flagged.running);
  const external = makeClock(300_000, "external");
  check("external mode ignores start", !startClock(external, t0).running);
  const settled = settleClock(startClock(makeClock(60_000, "builtin"), t0), t0 + 10_000);
  check("pause/settle freezes remaining", !settled.running && settled.remainingA === 50_000);
}

console.log(`\n${passed} passed, ${failed} failed`);
if (failed > 0) process.exit(1);
