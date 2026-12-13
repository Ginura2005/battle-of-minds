import type { ChessClock, ClockMode } from "../types";

export const DEFAULT_CHESS_MINUTES = 5;

export function initialMsFromMinutes(minutes: number): number {
  return Math.max(1, minutes) * 60_000;
}

export function makeClock(initialMs: number, mode: ClockMode = "external"): ChessClock {
  return {
    mode,
    initialMs,
    remainingA: initialMs,
    remainingB: initialMs,
    active: null,
    running: false,
    startedAt: null,
    flagged: null,
  };
}

/** Freeze elapsed time into remaining values (does not switch sides). */
export function settleClock(clock: ChessClock, now = Date.now()): ChessClock {
  if (!clock.running || !clock.active || clock.startedAt == null || clock.mode !== "builtin") {
    return { ...clock, running: false, startedAt: null };
  }
  const elapsed = Math.max(0, now - clock.startedAt);
  let remainingA = clock.remainingA;
  let remainingB = clock.remainingB;
  if (clock.active === "A") remainingA = Math.max(0, remainingA - elapsed);
  else remainingB = Math.max(0, remainingB - elapsed);

  const flagged = remainingA <= 0 ? "A" as const : remainingB <= 0 ? "B" as const : clock.flagged;
  return {
    ...clock,
    remainingA,
    remainingB,
    running: false,
    startedAt: null,
    flagged: flagged ?? null,
  };
}

/** Live displayed remaining for a side, accounting for wall-clock drift across devices. */
export function liveRemaining(clock: ChessClock, side: "A" | "B", now = Date.now()): number {
  if (clock.mode !== "builtin") return side === "A" ? clock.remainingA : clock.remainingB;
  const base = side === "A" ? clock.remainingA : clock.remainingB;
  if (!clock.running || clock.active !== side || clock.startedAt == null) return base;
  return Math.max(0, base - (now - clock.startedAt));
}

export function formatClock(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, "0")}`;
}

/** Start or resume — if no active side yet, Team A (board "white"/first) starts. */
export function startClock(clock: ChessClock, now = Date.now()): ChessClock {
  if (clock.mode !== "builtin" || clock.flagged) return clock;
  const settled = settleClock(clock, now);
  if (settled.flagged) return settled;
  const active = settled.active ?? "A";
  return {
    ...settled,
    active,
    running: true,
    startedAt: now,
  };
}

/** Player whose clock is running finished their move — stop them, start opponent. */
export function pressClock(clock: ChessClock, now = Date.now(), incrementMs = 0): ChessClock {
  if (clock.mode !== "builtin" || !clock.running || !clock.active || clock.flagged) return clock;
  const settled = settleClock(clock, now);
  if (settled.flagged) return settled;
  // Fischer-style: add increment to the side that just moved (if configured).
  let remainingA = settled.remainingA;
  let remainingB = settled.remainingB;
  if (incrementMs > 0) {
    if (settled.active === "A") remainingA += incrementMs;
    else remainingB += incrementMs;
  }
  const next = settled.active === "A" ? "B" : "A";
  return {
    ...settled,
    remainingA,
    remainingB,
    active: next,
    running: true,
    startedAt: now,
  };
}

export function pauseClock(clock: ChessClock, now = Date.now()): ChessClock {
  if (clock.mode !== "builtin") return clock;
  return settleClock(clock, now);
}

export function resetClock(clock: ChessClock): ChessClock {
  return makeClock(clock.initialMs, clock.mode);
}

export function switchClockMode(clock: ChessClock, mode: ClockMode, initialMs: number): ChessClock {
  return makeClock(mode === "builtin" ? initialMs : clock.initialMs || initialMs, mode);
}

export function detectFlag(clock: ChessClock, now = Date.now()): ChessClock {
  if (clock.mode !== "builtin" || clock.flagged) return clock;
  const a = liveRemaining(clock, "A", now);
  const b = liveRemaining(clock, "B", now);
  if (a > 0 && b > 0) return clock;
  const settled = settleClock(clock, now);
  return {
    ...settled,
    flagged: a <= 0 ? "A" : "B",
    running: false,
    startedAt: null,
  };
}
