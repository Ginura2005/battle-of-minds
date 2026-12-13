import React, { useState } from "react";
import { useStore } from "../store";
import type { Match, Outcome, Pod } from "../types";
import { podMatches, podWinner, seriesWins } from "../logic/pods";
import { podQualification } from "../logic/standings";
import { championshipQualifiers } from "../logic/teams";
import { championshipResult, champMatches } from "../logic/champ";
import { resultEntered, scoreMatch } from "../logic/score";
import { Badge, Btn, Card, EmptyNote, Modal, SectionTitle } from "../ui";
import { MatchScoreline, StandingsTable, matchStatusBadge, useTeamName } from "./shared";
import { ChessClockPanel } from "./ChessClockPanel";

export default function Tournament() {
  const { state, act, can } = useStore();
  const teamName = useTeamName();
  const [openMatch, setOpenMatch] = useState<string | null>(null);
  const [confirmChamp, setConfirmChamp] = useState(false);

  if (state.stage === "setup") {
    return <EmptyNote>The tournament has not started yet. Confirm all teams in the Team Builder, then press "Start Tournament".</EmptyNote>;
  }

  const quals = championshipQualifiers(state);
  const champResult = championshipResult(state);
  const inChamp = state.stage === "championship" || state.stage === "completed";
  const match = state.matches.find((m) => m.id === openMatch) ?? null;
  const completedCount = state.matches.filter((m) => m.status === "done").length;
  const liveCount = state.matches.filter((m) => m.status === "inprogress").length;
  const scheduledCount = state.matches.filter((m) => m.status === "scheduled").length;

  return (
    <div className="space-y-6">
      <Card className="overflow-hidden p-0">
        <div className="bg-gradient-to-r from-blue-600/15 via-violet-500/12 to-emerald-500/15 px-5 py-5">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-300">Match Control</p>
          <h2 className="mt-1 text-2xl font-black uppercase tracking-[0.08em] text-white">Run the tournament clearly</h2>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            {[
              ["Live", liveCount, "text-red-300"],
              ["Scheduled", scheduledCount, "text-sky-200"],
              ["Completed", completedCount, "text-emerald-300"],
            ].map(([label, value, tone]) => (
              <div key={String(label)} className="rounded-[1.4rem] border border-slate-200/10 bg-slate-950/65 px-4 py-4">
                <div className={`text-3xl font-black ${tone}`}>{value}</div>
                <div className="mt-1 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">{label} Matches</div>
              </div>
            ))}
          </div>
        </div>
      </Card>

      {/* Champion banner */}
      {state.stage === "completed" && champResult.championId && (
        <Card className="border-amber-300/40 bg-gradient-to-r from-amber-300/12 to-slate-950 text-center">
          <div className="text-5xl">🏆</div>
          <h2 className="mt-1 text-3xl font-black uppercase tracking-[0.08em] text-amber-100">{teamName(champResult.championId)}</h2>
          <p className="text-sm font-semibold uppercase tracking-[0.24em] text-amber-200/80">Battle of Minds Champion</p>
        </Card>
      )}

      {/* Championship stage */}
      {inChamp && (
        <Card className="border-violet-400/30 bg-slate-950/82">
          <SectionTitle right={<Badge color="purple">{state.champMode === "grandfinal" ? "Best-of-3 Grand Final" : "Round Robin"}</Badge>}>
            Championship Stage
          </SectionTitle>
          <div className="grid gap-4 lg:grid-cols-2">
            <div className="space-y-2">
              {champMatches(state).map((m) => (
                <MatchRow key={m.id} m={m} label={state.champMode === "grandfinal" ? `Game ${m.round}` : `Match ${m.round}`} onOpen={() => setOpenMatch(m.id)} />
              ))}
            </div>
            <div>
              {state.champMode !== "grandfinal" && (
                <StandingsTable teamIds={state.champTeamIds} matches={champMatches(state)} />
              )}
              {state.champMode === "grandfinal" && <GrandFinalSeries />}
            </div>
          </div>
          {/* Championship armageddon */}
          {champResult.armageddonBetween && !state.armageddon["champ"] && (
            <ArmageddonPanel armKey="champ" teamIds={champResult.armageddonBetween} />
          )}
        </Card>
      )}

      {/* Start championship gate */}
      {state.stage === "pods" && (
        <Card className={quals.ready ? "border-emerald-400/40" : ""}>
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex-1">
              <h3 className="font-black uppercase tracking-[0.12em] text-white">Championship qualification</h3>
              <p className="mt-2 text-sm text-slate-300">
                {quals.ready
                  ? `Ready — qualifiers: ${quals.teamIds.map(teamName).join(", ")}${quals.mode === "grandfinal" ? " (Best-of-3 Grand Final)" : ""}`
                  : quals.armageddonPods.length > 0
                    ? `Blocked — Armageddon decider required in ${quals.armageddonPods.join(", ")}`
                    : "Waiting for all pod matches to complete. Qualifiers auto-populate the moment the last result is saved."}
              </p>
            </div>
            <Btn variant="success" disabled={!quals.ready || !can("director")}
              title={can("director") ? undefined : "Event Director only"}
              onClick={() => setConfirmChamp(true)}>
              👑 Start Championship
            </Btn>
          </div>
        </Card>
      )}

      {/* Pods */}
      <div className="grid gap-4 xl:grid-cols-2">
        {state.pods.map((pod) => <PodCard key={pod.id} pod={pod} onOpen={setOpenMatch} />)}
      </div>

      {match && <ScoreModal m={match} onClose={() => setOpenMatch(null)} />}

      <Modal open={confirmChamp} onClose={() => setConfirmChamp(false)} title="Start Championship?">
        <p className="mb-4 text-sm text-zinc-300">
          {quals.mode === "grandfinal" ? "Best-of-3 Grand Final" : "Round robin"} between:{" "}
          <b>{quals.teamIds.map(teamName).join(", ")}</b>. Fixtures will be generated; pod results become final.
        </p>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setConfirmChamp(false)}>Cancel</Btn>
          <Btn variant="success" onClick={() => { act({ type: "startChampionship" }); setConfirmChamp(false); }}>Confirm & generate</Btn>
        </div>
      </Modal>
    </div>
  );
}

function GrandFinalSeries() {
  const { state } = useStore();
  const teamName = useTeamName();
  const wins: Record<string, number> = {};
  for (const id of state.champTeamIds) wins[id] = 0;
  for (const m of champMatches(state)) {
    if (m.status !== "done") continue;
    const s = scoreMatch(m);
    if (s.winner === "A") wins[m.a] += 1;
    if (s.winner === "B") wins[m.b] += 1;
  }
  return (
    <div className="rounded-[1.5rem] border border-slate-200/10 bg-slate-900/75 p-4 text-center">
      <div className="text-xs font-black uppercase tracking-[0.16em] text-slate-400">Series (first to 2)</div>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-3 text-lg font-black text-white sm:gap-4 sm:text-xl">
        <span>{teamName(state.champTeamIds[0])}</span>
        <span className="rounded-2xl bg-white px-4 py-2 text-slate-950">{wins[state.champTeamIds[0]] ?? 0} – {wins[state.champTeamIds[1]] ?? 0}</span>
        <span>{teamName(state.champTeamIds[1])}</span>
      </div>
    </div>
  );
}

function PodCard({ pod, onOpen }: { pod: Pod; onOpen: (id: string) => void }) {
  const { state } = useStore();
  const ms = podMatches(pod, state.matches);
  const colors = podQualification(pod, state.matches);
  const winner = podWinner(pod, state.matches);
  const complete = ms.length > 0 && ms.every((m) => m.status === "done");
  const needsArm = complete && !winner && !state.armageddon[pod.id];
  const teamName = useTeamName();

  return (
    <Card className="bg-slate-950/78">
      <SectionTitle
        right={
          <div className="flex items-center gap-2">
            <Badge color="gray">{pod.format === "bo3" ? "Best-of-3" : "Round Robin"}</Badge>
            {(winner || state.armageddon[pod.id]) && <Badge color="green">Winner: {teamName(winner ?? state.armageddon[pod.id])}</Badge>}
          </div>
        }
      >
        {pod.name}
      </SectionTitle>

      {pod.format === "bo3" && <Bo3Strip pod={pod} />}

      <div className="mb-3 space-y-2">
        {ms.map((m) => (
          <MatchRow key={m.id} m={m} label={pod.format === "bo3" ? `Game ${m.round}` : `Match ${m.round}`} onOpen={() => onOpen(m.id)} />
        ))}
      </div>

      <StandingsTable teamIds={pod.teamIds} matches={ms} colors={colors} />
      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.12em] text-slate-500">
        ● green = mathematically qualified · yellow = still possible · red = eliminated (remaining-fixture simulation)
      </p>

      {needsArm && <ArmageddonPanel armKey={pod.id} teamIds={pod.teamIds} />}
    </Card>
  );
}

function Bo3Strip({ pod }: { pod: Pod }) {
  const { state } = useStore();
  const teamName = useTeamName();
  const wins = seriesWins(pod, state.matches);
  const [x, y] = pod.teamIds;
  return (
    <div className="mb-4 rounded-[1.4rem] border border-slate-200/10 bg-slate-900/70 px-4 py-3 text-center text-sm font-bold text-white">
      Series: {teamName(x)} <span className="mx-1 rounded-xl bg-white px-3 py-1 text-base font-black text-slate-950">{wins[x]} – {wins[y]}</span> {teamName(y)}
      <span className="ml-2 text-xs font-normal text-slate-400">(first to 2 wins advances)</span>
    </div>
  );
}

function ArmageddonPanel({ armKey, teamIds }: { armKey: string; teamIds: string[] }) {
  const { state, act, can } = useStore();
  const teamName = useTeamName();
  if (state.armageddon[armKey]) return null;
  return (
    <div className="mt-3 rounded-[1.5rem] border border-red-400/40 bg-red-400/10 p-4">
      <h4 className="font-black uppercase tracking-[0.08em] text-red-100">Armageddon Chess Match Required</h4>
      <p className="mb-3 mt-2 text-sm text-slate-200">
        All four tiebreakers are exhausted. Play a single decisive Armageddon chess game and record the winner:
      </p>
      <div className="flex flex-wrap gap-2">
        {teamIds.map((id) => (
          <Btn key={id} variant="danger" disabled={!can("director") && !can("editLocked")}
            title={can("director") || can("editLocked") ? undefined : "Score Manager or Event Director only"}
            onClick={() => act({ type: "recordArmageddon", key: armKey, winnerId: id })}>
            {teamName(id)} won
          </Btn>
        ))}
      </div>
    </div>
  );
}

function MatchRow({ m, label, onOpen }: { m: Match; label: string; onOpen: () => void }) {
  return (
    <button
      onClick={onOpen}
      className="block w-full rounded-[1.4rem] border border-slate-200/10 bg-slate-900/75 px-4 py-3 text-left transition-colors hover:border-emerald-400/35 hover:bg-slate-900"
    >
      <div className="mb-2 flex items-center justify-between gap-3 text-[11px] text-slate-400">
        <span className="font-black uppercase tracking-[0.16em]">{label}</span>
        {matchStatusBadge(m)}
      </div>
      <MatchScoreline m={m} />
    </button>
  );
}

// ---------- Score entry ----------

const OUTCOME_LABELS: { v: Outcome; label: (a: string, b: string) => string }[] = [
  { v: "A", label: (a) => `${a} won` },
  { v: "D", label: () => "Draw" },
  { v: "B", label: (_, b) => `${b} won` },
];

function ScoreModal({ m, onClose }: { m: Match; onClose: () => void }) {
  const { state, act, can } = useStore();
  const teamName = useTeamName();
  const [confirming, setConfirming] = useState(false);
  const s = scoreMatch(m);
  const nameA = teamName(m.a);
  const nameB = teamName(m.b);
  const teamA = state.teams.find((t) => t.id === m.a);
  const teamB = state.teams.find((t) => t.id === m.b);

  const boardPlayer = (teamId: "a" | "b", board: number): string => {
    const team = teamId === "a" ? teamA : teamB;
    if (!team) return "?";
    const role = board === 0 ? "Chess-1" : "Chess-2";
    const pid = Object.entries(team.roles).find(([, r]) => r === role)?.[0];
    return state.participants.find((p) => p.id === pid)?.name ?? role;
  };

  const locked = m.locked;
  const chessOk = can("enterChess") && !locked;
  const unoOk = can("enterUno") && !locked;

  return (
    <Modal open onClose={onClose} title={`${nameA} vs ${nameB}`} wide>
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <MatchScoreline m={m} big />
        </div>
        {locked && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-emerald-400/35 bg-emerald-400/10 px-4 py-3 text-sm">
            <span className="font-semibold text-emerald-300">🔒 Result saved & locked</span>
            {can("editLocked") ? (
              <Btn small variant="warn" onClick={() => act({ type: "unlockMatch", matchId: m.id })}>
                Unlock for edit (audited)
              </Btn>
            ) : (
              <span className="text-xs text-slate-400">Only Score Manager / Event Director can edit</span>
            )}
          </div>
        )}

        {/* Chess boards */}
        <div>
          <h4 className="mb-2 text-sm font-black uppercase tracking-[0.16em] text-slate-300">♟ Chess — Win 2 · Draw 1 · Loss 0 (per board)</h4>
          <p className="mb-3 text-xs text-slate-400">
            Built-in clocks are optional and sync live. Boards can use their own timer apps and still enter results normally.
          </p>
          {[0, 1].map((b) => {
            const clock = m.clocks?.[b];
            return (
              <div key={b} className="mb-3 rounded-[1.5rem] border border-slate-200/10 bg-slate-900/70 p-4">
                <div className="mb-3 text-xs font-semibold text-slate-400">
                  Board {b + 1}: {boardPlayer("a", b)} ({nameA}) vs {boardPlayer("b", b)} ({nameB})
                </div>
                <ChessClockPanel match={m} board={b} nameA={nameA} nameB={nameB} disabled={locked} />
                {clock?.flagged && !m.boards[b] && chessOk && (
                  <div className="mt-2">
                    <Btn
                      small
                      variant="danger"
                      onClick={() => act({
                        type: "setBoard",
                        matchId: m.id,
                        board: b,
                        outcome: clock.flagged === "A" ? "B" : "A",
                      })}
                    >
                      Award timeout win to {clock.flagged === "A" ? nameB : nameA}
                    </Btn>
                  </div>
                )}
                <div className="mt-3 grid gap-2 sm:grid-cols-3">
                  {OUTCOME_LABELS.map(({ v, label }) => (
                    <button
                      key={v}
                      disabled={!chessOk}
                      onClick={() => act({ type: "setBoard", matchId: m.id, board: b, outcome: m.boards[b] === v ? null : v })}
                      className={`rounded-2xl border px-3 py-4 text-sm font-bold transition-colors disabled:opacity-40 ${
                        m.boards[b] === v
                          ? "border-blue-300/20 bg-blue-600 text-white"
                          : "border-slate-200/10 bg-slate-950 text-slate-300 hover:border-slate-300/20"
                      }`}
                    >
                      {label(nameA, nameB)}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {!can("enterChess") && <p className="text-xs text-amber-300">Your role cannot enter chess results.</p>}
        </div>

        {/* UNO */}
        <div>
          <h4 className="mb-2 text-sm font-black uppercase tracking-[0.16em] text-slate-300">🃏 UNO — winning team gets 4 points</h4>
          <div className="grid gap-2 sm:grid-cols-2">
            {(["A", "B"] as const).map((side) => (
              <button
                key={side}
                disabled={!unoOk}
                onClick={() => act({ type: "setUno", matchId: m.id, winner: m.unoWinner === side ? null : side })}
                className={`rounded-2xl border px-3 py-4 text-sm font-bold transition-colors disabled:opacity-40 ${
                  m.unoWinner === side
                    ? "border-red-300/20 bg-red-600 text-white"
                    : "border-slate-200/10 bg-slate-950 text-slate-300 hover:border-slate-300/20"
                }`}
              >
                {side === "A" ? nameA : nameB} won the table
              </button>
            ))}
          </div>
          {!can("enterUno") && <p className="mt-1 text-xs text-amber-300">Your role cannot enter UNO results.</p>}
        </div>

        {/* Totals + save */}
        <div className="rounded-[1.5rem] border border-slate-200/10 bg-slate-900/70 p-4">
          <div className="grid grid-cols-3 gap-2 text-center text-sm">
            <div />
            <div className="font-black uppercase tracking-[0.08em] text-white">{nameA}</div>
            <div className="font-black uppercase tracking-[0.08em] text-white">{nameB}</div>
            <div className="text-left text-slate-400">Chess</div><div>{s.chessA}</div><div>{s.chessB}</div>
            <div className="text-left text-slate-400">UNO</div><div>{s.unoA}</div><div>{s.unoB}</div>
            <div className="text-left font-bold text-slate-200">Match total</div>
            <div className="text-lg font-black">{s.totalA}</div>
            <div className="text-lg font-black">{s.totalB}</div>
            <div className="text-left text-slate-400">Match points</div>
            <div>{resultEntered(m) ? s.mpA : "—"}</div>
            <div>{resultEntered(m) ? s.mpB : "—"}</div>
          </div>
        </div>

        {!locked && (
          confirming ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] border border-amber-300/35 bg-amber-300/10 p-4">
              <span className="text-sm font-semibold text-amber-200">
                Confirm: {nameA} {s.totalA} – {s.totalB} {nameB}? This locks the match.
              </span>
              <div className="flex gap-2">
                <Btn small variant="ghost" onClick={() => setConfirming(false)}>Back</Btn>
                <Btn small variant="success" onClick={() => { act({ type: "saveResult", matchId: m.id }); setConfirming(false); onClose(); }}>
                  ✓ Confirm & lock
                </Btn>
              </div>
            </div>
          ) : (
            <Btn
              className="w-full"
              variant="success"
              disabled={!resultEntered(m) || !can("saveResult")}
              title={!resultEntered(m) ? "Enter both chess boards and the UNO winner first" : undefined}
              onClick={() => setConfirming(true)}
            >
              Save Result
            </Btn>
          )
        )}
      </div>
    </Modal>
  );
}
