import React, { useEffect, useRef, useState } from "react";
import type { ChessClock, Match } from "../types";
import { useStore } from "../store";
import {
  formatClock, liveRemaining,
} from "../logic/clock";
import { Badge, Btn } from "../ui";

export function ChessClockPanel({
  match, board, nameA, nameB, disabled,
}: {
  match: Match;
  board: number;
  nameA: string;
  nameB: string;
  disabled?: boolean;
}) {
  const { act, can } = useStore();
  const clock: ChessClock | undefined = match.clocks?.[board];
  const [now, setNow] = useState(Date.now());
  const allowed = can("enterChess") && !disabled;

  const flaggedOnceRef = useRef(false);

  // Local UI tick only — Firestore syncs on Start / Press / Pause / Reset / Flag.
  useEffect(() => {
    if (!clock || clock.mode !== "builtin" || !clock.running) return;
    const id = window.setInterval(() => setNow(Date.now()), 250);
    return () => window.clearInterval(id);
  }, [clock?.mode, clock?.running, clock?.startedAt, clock?.active]);

  useEffect(() => {
    flaggedOnceRef.current = false;
  }, [match.id, board, clock?.mode]);

  // Detect flag fall once — do not spam cloud writes.
  useEffect(() => {
    if (!clock || clock.mode !== "builtin" || clock.flagged || !clock.running || flaggedOnceRef.current) return;
    const a = liveRemaining(clock, "A", now);
    const b = liveRemaining(clock, "B", now);
    if (a <= 0 || b <= 0) {
      flaggedOnceRef.current = true;
      act({ type: "clockFlag", matchId: match.id, board });
    }
  }, [now, clock, match.id, board, act]);

  if (!clock) return null;

  const remA = liveRemaining(clock, "A", now);
  const remB = liveRemaining(clock, "B", now);
  const lowA = remA <= 30_000;
  const lowB = remB <= 30_000;

  return (
    <div className="mt-3 rounded-2xl border border-slate-200/10 bg-slate-950/80 p-3">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <div className="text-[11px] font-black uppercase tracking-[0.16em] text-slate-400">
          Chess clock · {Math.round(clock.initialMs / 60_000)}+0 sudden death
        </div>
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={!allowed}
            onClick={() => act({ type: "setClockMode", matchId: match.id, board, mode: "external" })}
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              clock.mode === "external" ? "bg-sky-500 text-white" : "bg-slate-800 text-slate-400"
            }`}
          >
            Own timer
          </button>
          <button
            type="button"
            disabled={!allowed}
            onClick={() => act({ type: "setClockMode", matchId: match.id, board, mode: "builtin" })}
            className={`rounded-full px-2.5 py-1 text-[11px] font-bold ${
              clock.mode === "builtin" ? "bg-emerald-500 text-slate-950" : "bg-slate-800 text-slate-400"
            }`}
          >
            Built-in
          </button>
        </div>
      </div>

      {clock.mode === "external" ? (
        <p className="text-xs text-slate-400">
          Using an external chess clock / phone app. Enter the board result when the game finishes — no built-in timer required.
        </p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {([
              { side: "A" as const, name: nameA, rem: remA, low: lowA },
              { side: "B" as const, name: nameB, rem: remB, low: lowB },
            ]).map(({ side, name, rem, low }) => {
              const active = clock.running && clock.active === side;
              const flagged = clock.flagged === side;
              return (
                <button
                  key={side}
                  type="button"
                  disabled={!allowed || !!clock.flagged}
                  onClick={() => {
                    if (!clock.running) act({ type: "clockStart", matchId: match.id, board });
                    else if (clock.active === side) act({ type: "clockPress", matchId: match.id, board });
                  }}
                  className={`rounded-2xl border px-3 py-4 text-left transition-colors disabled:opacity-50 ${
                    flagged
                      ? "border-red-400 bg-red-600 text-white"
                      : active
                        ? "border-amber-300 bg-amber-400 text-slate-950 shadow-lg shadow-amber-900/30"
                        : "border-slate-200/10 bg-slate-900 text-white"
                  }`}
                >
                  <div className="text-[10px] font-bold uppercase tracking-[0.14em] opacity-80">{name}</div>
                  <div className={`mt-1 font-black tabular-nums tracking-tight ${low || flagged ? "text-red-200" : ""} ${
                    rem >= 600_000 ? "text-3xl" : "text-4xl"
                  }`}>
                    {formatClock(rem)}
                  </div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.12em] opacity-70">
                    {flagged ? "Flagged" : active ? "Running — tap after move" : clock.running ? "Waiting" : "Tap to start / switch"}
                  </div>
                </button>
              );
            })}
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            {!clock.running && !clock.flagged && (
              <Btn small variant="success" disabled={!allowed} onClick={() => act({ type: "clockStart", matchId: match.id, board })}>
                ▶ Start
              </Btn>
            )}
            {clock.running && (
              <Btn small variant="warn" disabled={!allowed} onClick={() => act({ type: "clockPause", matchId: match.id, board })}>
                ⏸ Pause
              </Btn>
            )}
            {clock.running && (
              <Btn small variant="primary" disabled={!allowed} onClick={() => act({ type: "clockPress", matchId: match.id, board })}>
                ⇄ Switch (moved)
              </Btn>
            )}
            <Btn small variant="ghost" disabled={!allowed} onClick={() => act({ type: "clockReset", matchId: match.id, board })}>
              Reset
            </Btn>
            {clock.flagged && (
              <Badge color="red">
                {clock.flagged === "A" ? nameA : nameB} flagged — award win to the other side below
              </Badge>
            )}
          </div>
        </>
      )}
    </div>
  );
}
