# Battle of Minds

A tournament manager for an UNO × Chess team event, run by volunteers on phones and laptops on the day.

## The event

Teams of four play head to head. Two players from each side play chess on two boards at the same time, and the other two share one UNO table. Chess pays 2 points for a win and 1 for a draw on each board. The UNO table pays 4 points to the winning side. So a match is worth 8 points in total.

Teams are split into pods and play everyone in their pod. The pod winners go through to a championship round robin. The full rules are in [Gameplay.md](Gameplay.md).

## Why it's built this way

**The rules live in plain functions.** Pod sizing, fixtures, scoring, standings and qualification are in `src/logic/` and don't touch React or Firebase. That made them easy to test against the examples in Gameplay.md, and `tests/run.ts` does exactly that.

**The format adapts to the number of teams.** The event only supports 5 to 9 teams, and each count has its own plan:

- 9 teams: three pods of 3.
- 8 teams: 3, 3 and 2.
- 7 teams: 3, 2 and 2.
- 6 teams: two pods of 3. Both winners and the best runner-up go to the championship.
- 5 teams: 3 and 2. The two winners play a best-of-three grand final.

A pod with only two teams plays a best-of-three series instead of a round robin. Game 3 is only created if the first two games don't settle it.

**Tie-breaks follow the rule sheet in order.** Match points, then head to head (only when exactly two teams are tied), then total game points, then chess points. If it's still level, the app asks for an Armageddon chess result.

**Qualification is worked out live.** For each pod the app simulates the remaining fixtures and marks a team green (through), red (out) or yellow (still possible). Volunteers don't have to do that maths by hand.

**One shared Firestore document.** The whole event state is a single JSON payload in `events/live`. Every device listens to it and writes the whole thing back. Writes are last-writer-wins, using a timestamp and a client id to ignore stale echoes. It is simple, and it fits one room for one afternoon. Firestore's offline cache keeps a device usable if the Wi-Fi drops.

**Chess clocks don't tick through the database.** A clock stores the remaining time and the moment it started. Each device works out the live display locally, so nothing writes to Firestore every second. Boards can also switch to "external" and use their own clock app.

**Roles, not logins.** Staff pick a role (Registration, Chess, UNO, Score Manager, Event Director) and the UI limits what they can do. Saved results are locked, and only a Score Manager or the Director can unlock them. Every change goes into an audit log, capped at 400 entries so the document stays under Firestore's size limit.

## Features

- Registration with duplicate flagging. A flagged entry can be merged, kept or moved to the reserve pool.
- Team builder with captains, fixed player roles (Chess 1, Chess 2, UNO 1, UNO 2) and auto-fill from the unassigned pool.
- Check-in with player swaps from the reserve pool.
- Pod generation, optionally shuffled.
- Result entry per board and per UNO table, with lock and unlock.
- Built-in synced chess clocks, or external timers.
- Championship stage, best-of-three deciders and Armageddon tie-breaks.
- A read-only projector dashboard with live matches and the leaderboard.
- Analytics with CSV export of participants, standings and match results.
- Audit log.

## Stack

React 19, TypeScript, Vite 7, Tailwind CSS 4, Firebase (Firestore, anonymous Auth, Hosting).

## Running it locally

You need Node 20 or later and a Firebase project with Firestore turned on. Anonymous Auth is optional.

1. Copy `.env.example` to `.env.local` and fill in your web app config:
   `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`, and optionally `VITE_FIREBASE_MEASUREMENT_ID`.
2. Copy `.firebaserc.example` to `.firebaserc` and set your project id.
3. `npm install`, then `npm run dev`.
4. `npm test` runs the rules tests.

To deploy: `npm run build`, then `firebase deploy --only firestore:rules,hosting`.

On first load with an empty database the app writes a small set of made-up sample teams. You can wipe it with "Reset event" as the Event Director.

## Structure

```
src/
  logic/      pods, fixtures, scoring, standings, championship, clocks, sample data
  views/      one file per tab (Registration, Team Builder, Tournament, Check-In, ...)
  store.tsx   reducer, role permissions, audit log, Firestore sync
  firebase.ts Firebase setup
tests/run.ts  rule checks taken from Gameplay.md
firestore.rules
Gameplay.md   the tournament rules
```

## Status

This was built for one specific event. It is not a general tournament platform. The Firestore rules let anyone read and write the single `events/live` document as long as it passes schema checks, and staff roles are picked from a menu rather than tied to accounts. That was fine for a closed room. Lock the rules down before using it anywhere public.

This is a cleaned public snapshot of a private repo. The real registration lists, Firebase project config and build output have been removed, and the seed data has been replaced with made-up teams.
