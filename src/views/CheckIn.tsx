import React, { useState } from "react";
import { useStore } from "../store";
import type { Participant, Team } from "../types";
import { Badge, Btn, Card, EmptyNote, Field, Modal, SectionTitle, inputCls } from "../ui";

export default function CheckIn() {
  const { state, act, can } = useStore();
  const [query, setQuery] = useState("");
  const [swap, setSwap] = useState<{ team: Team; out: Participant } | null>(null);

  const q = query.trim().toLowerCase();
  const active = state.participants.filter((p) => !p.duplicateOf);
  const matches = (p: Participant) => !q || p.name.toLowerCase().includes(q);
  const assignedIds = new Set(state.teams.flatMap((t) => t.playerIds));
  const poolPeople = active.filter((p) => !assignedIds.has(p.id) && matches(p));
  const checkedIn = active.filter((p) => p.checkin === "in").length;

  return (
    <div className="space-y-5">
      <Card className="overflow-hidden p-0">
        <div className="bg-gradient-to-r from-emerald-500/15 via-blue-500/10 to-slate-900 px-5 py-5">
          <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-300">Check-In Desk</p>
          <h2 className="mt-1 text-2xl font-black uppercase tracking-[0.08em] text-white">Track attendance quickly</h2>
          <p className="mt-2 max-w-3xl text-sm text-slate-300">
            Search once, confirm arrivals with large touch targets, and handle substitutions without leaving the check-in flow.
          </p>
        </div>
      </Card>

      <Card className="flex flex-wrap items-center gap-3">
        <input
          className={inputCls + " max-w-sm"}
          placeholder="🔎 Search participant name…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <Badge color="green">{checkedIn} / {active.length} checked in</Badge>
        <span className="text-xs text-slate-500">
          Cutoff: {state.event.checkinCutoffMinutes} min before a team's match — no-shows are flagged manually, substitution is always a human decision.
        </span>
      </Card>

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {state.teams.map((team) => {
          const players = team.playerIds
            .map((id) => state.participants.find((p) => p.id === id))
            .filter((p): p is Participant => !!p && matches(p));
          if (players.length === 0 && q) return null;
          return (
            <Card key={team.id} className="bg-slate-900/78">
              <SectionTitle>{team.name}</SectionTitle>
              <div className="space-y-2">
                {players.map((p) => (
                  <PersonRow
                    key={p.id}
                    p={p}
                    canSwap={p.checkin === "absent" && can("director")}
                    onSwap={() => setSwap({ team, out: p })}
                  />
                ))}
              </div>
            </Card>
          );
        })}

        <Card className="bg-slate-900/78">
          <SectionTitle>Pools (Unassigned + Reserve)</SectionTitle>
          <div className="space-y-2">
            {poolPeople.length === 0 && <EmptyNote>Nobody in the pools{q ? " matches your search" : ""}.</EmptyNote>}
            {poolPeople.map((p) => <PersonRow key={p.id} p={p} />)}
          </div>
        </Card>
      </div>

      {swap && <SwapModal team={swap.team} out={swap.out} onClose={() => setSwap(null)} />}
    </div>
  );
}

function PersonRow({ p, canSwap, onSwap }: { p: Participant; canSwap?: boolean; onSwap?: () => void }) {
  const { act, can } = useStore();
  const allowed = can("checkin");
  return (
    <div className={`flex flex-wrap items-center gap-2 rounded-2xl border px-4 py-3 ${
      p.checkin === "in" ? "border-emerald-400/35 bg-emerald-400/12"
      : p.checkin === "absent" ? "border-red-400/35 bg-red-400/12"
      : "border-slate-200/10 bg-slate-900/85"
    }`}>
      <div className="flex-1">
        <div className="text-sm font-bold text-white">{p.name}</div>
        {p.notes && <div className="text-[11px] text-slate-500">{p.notes}</div>}
      </div>
      {p.checkin === "none" && (
        <>
          <Btn small variant="success" disabled={!allowed} onClick={() => act({ type: "setCheckin", id: p.id, checkin: "in" })}>✓ In</Btn>
          <Btn small variant="danger" disabled={!allowed} onClick={() => act({ type: "setCheckin", id: p.id, checkin: "absent" })}>Absent</Btn>
        </>
      )}
      {p.checkin === "in" && (
        <>
          <Badge color="green">Checked in</Badge>
          <Btn small variant="ghost" disabled={!allowed} onClick={() => act({ type: "setCheckin", id: p.id, checkin: "none" })}>Undo</Btn>
        </>
      )}
      {p.checkin === "absent" && (
        <>
          <Badge color="red">Absent</Badge>
          {canSwap && <Btn small variant="warn" onClick={onSwap}>Swap in reserve</Btn>}
          <Btn small variant="ghost" disabled={!allowed} onClick={() => act({ type: "setCheckin", id: p.id, checkin: "none" })}>Undo</Btn>
        </>
      )}
    </div>
  );
}

function SwapModal({ team, out, onClose }: { team: Team; out: Participant; onClose: () => void }) {
  const { state, act } = useStore();
  const [pick, setPick] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const assignedIds = new Set(state.teams.flatMap((t) => t.playerIds));
  const candidates = state.participants.filter(
    (p) => !p.duplicateOf && !assignedIds.has(p.id) && p.checkin !== "absent",
  );
  // Reserve pool first — the standard way gaps were patched at the real event.
  candidates.sort((a, b) => (a.pool === b.pool ? 0 : a.pool === "reserve" ? -1 : 1));

  return (
    <Modal open onClose={onClose} title={`Substitute ${out.name} (${team.name})`}>
      <p className="mb-3 text-sm text-slate-300">
        This is a mid-tournament roster change and affects fairness — it is written to the audit log with your note.
        The substitute inherits <b>{team.roles[out.id] ?? "no role"}</b>.
      </p>
      <div className="mb-3 max-h-60 space-y-1.5 overflow-y-auto">
        {candidates.length === 0 && <EmptyNote>No available reserve or unassigned players.</EmptyNote>}
        {candidates.map((p) => (
          <button
            key={p.id}
            onClick={() => setPick(p.id)}
            className={`flex w-full items-center justify-between rounded-2xl border px-4 py-3 text-left text-sm font-semibold ${
              pick === p.id ? "border-emerald-400/50 bg-emerald-400/15" : "border-slate-200/10 bg-slate-900/80 hover:border-slate-300/20"
            }`}
          >
            {p.name}
            <Badge color={p.pool === "reserve" ? "blue" : "yellow"}>{p.pool === "reserve" ? "Reserve" : "Unassigned"}</Badge>
          </button>
        ))}
      </div>
      <Field label="Reason / note (required)">
        <input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. no-show at cutoff, bench substitution" />
      </Field>
      <div className="mt-4 flex justify-end gap-2">
        <Btn variant="ghost" onClick={onClose}>Cancel</Btn>
        <Btn
          variant="warn"
          disabled={!pick || !note.trim()}
          onClick={() => {
            if (pick) act({ type: "swapPlayer", teamId: team.id, outPid: out.id, inPid: pick, note: note.trim() });
            onClose();
          }}
        >
          Confirm substitution
        </Btn>
      </div>
    </Modal>
  );
}
