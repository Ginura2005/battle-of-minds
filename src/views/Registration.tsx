import React, { useState } from "react";
import { useStore, type NewParticipant } from "../store";
import { EXPERIENCE_LEVELS, type Experience, type Participant } from "../types";
import { participantTeam } from "../logic/teams";
import { Badge, Btn, Card, EmptyNote, Field, Modal, SectionTitle, inputCls, selectCls } from "../ui";

const BLANK: NewParticipant = {
  name: "", email: "", phone: "", org: "",
  chessExp: "Beginner", unoExp: "Beginner", dietary: "", emergency: "",
};

export default function Registration() {
  const { state, act, can } = useStore();
  const [form, setForm] = useState<NewParticipant>(BLANK);
  const [source, setSource] = useState<"public" | "manual">("public");
  const [confirmReset, setConfirmReset] = useState(false);
  const [savedFlash, setSavedFlash] = useState(false);

  const active = state.participants.filter((p) => !p.duplicateOf);
  const assignedIds = new Set(state.teams.flatMap((t) => t.playerIds));
  const unassigned = active.filter((p) => !assignedIds.has(p.id) && p.pool === "unassigned");
  const reserve = active.filter((p) => !assignedIds.has(p.id) && p.pool === "reserve");
  const flagged = active.filter((p) => p.flagged);
  const checkedIn = active.filter((p) => p.checkin === "in");

  const submit = () => {
    if (!form.name.trim()) return;
    act({ type: "addParticipant", data: { ...form, name: form.name.trim() }, source });
    setForm(BLANK);
    setSavedFlash(true);
    setTimeout(() => setSavedFlash(false), 2500);
  };

  const set = (k: keyof NewParticipant) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setForm((f) => ({ ...f, [k]: e.target.value }));

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <div className="space-y-6 lg:col-span-2">
        <Card className="overflow-hidden p-0">
          <div className="bg-gradient-to-r from-blue-600/15 via-yellow-400/8 to-emerald-500/15 px-5 py-5">
            <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-300">Registration Desk</p>
            <h2 className="mt-1 text-2xl font-black uppercase tracking-[0.08em] text-white">Fast check-in friendly intake</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-300">
              Register players quickly, review duplicate flags, and keep the player pool ready for team formation.
            </p>
          </div>
        </Card>

        {/* Live counts */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
          {[
            ["Registered", active.length, "text-zinc-100"],
            ["Checked-In", checkedIn.length, "text-emerald-300"],
            ["Unassigned", unassigned.length, "text-amber-300"],
            ["Reserve", reserve.length, "text-sky-300"],
            ["Dup. Pending", flagged.length, flagged.length ? "text-red-300" : "text-zinc-100"],
            ["Teams", state.teams.length, "text-violet-300"],
          ].map(([label, n, cls]) => (
            <Card key={label as string} className="bg-slate-900/72 text-center">
              <div className={`text-2xl font-black ${cls}`}>{n}</div>
              <div className="text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">{label}</div>
            </Card>
          ))}
        </div>

        {/* Duplicate review queue */}
        {flagged.length > 0 && (
          <Card className="border-red-400/35 bg-red-400/10">
            <SectionTitle>⚠️ Possible Duplicates — needs review</SectionTitle>
            <div className="space-y-2">
              {flagged.map((p) => {
                const target = state.participants.find((x) => x.id === p.flagged);
                return (
                  <div key={p.id} className="flex flex-wrap items-center gap-2 rounded-2xl border border-red-300/20 bg-slate-950/70 p-3">
                    <div className="flex-1">
                      <span className="font-bold">{p.name}</span>
                      <span className="text-sm text-slate-400"> looks like a duplicate of </span>
                      <span className="font-bold">{target?.name ?? "?"}</span>
                      <div className="text-xs text-slate-500">
                        {p.email || "no email"} · {p.phone || "no phone"} · registered {new Date(p.createdAt).toLocaleTimeString()}
                      </div>
                    </div>
                    {can("manageParticipants") ? (
                      <div className="flex gap-2">
                        <Btn small variant="danger" onClick={() => act({ type: "resolveDuplicate", id: p.id, resolution: "merge" })}>Merge</Btn>
                        <Btn small variant="ghost" onClick={() => act({ type: "resolveDuplicate", id: p.id, resolution: "keep" })}>Keep Both</Btn>
                        <Btn small variant="warn" onClick={() => act({ type: "resolveDuplicate", id: p.id, resolution: "reserve" })}>→ Reserve</Btn>
                      </div>
                    ) : <Badge color="red">Event Director / organizer resolves</Badge>}
                  </div>
                );
              })}
            </div>
          </Card>
        )}

        {/* Participant list */}
        <Card>
          <SectionTitle>Participants</SectionTitle>
          {active.length === 0 ? (
            <EmptyNote>No participants yet — use the registration form.</EmptyNote>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200/10 text-xs uppercase tracking-[0.16em] text-slate-400">
                    <th className="py-2 pr-3">Name</th>
                    <th className="py-2 pr-3">Chess / UNO</th>
                    <th className="py-2 pr-3">Status</th>
                    <th className="py-2 pr-3">Notes</th>
                    <th className="py-2">Pool</th>
                  </tr>
                </thead>
                <tbody>
                  {active.map((p) => <Row key={p.id} p={p} />)}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        {/* Registration form */}
        <Card>
          <SectionTitle
            right={
              <div className="flex rounded-2xl border border-slate-200/10 bg-slate-950/60 p-1 text-xs font-semibold">
                {(["public", "manual"] as const).map((s) => (
                  <button
                    key={s}
                    onClick={() => setSource(s)}
                    className={`rounded-xl px-3 py-2 font-black uppercase tracking-[0.12em] ${source === s ? "bg-white text-slate-950" : "text-slate-400"}`}
                  >
                    {s === "public" ? "Public form" : "Walk-in"}
                  </button>
                ))}
              </div>
            }
          >
            Register Participant
          </SectionTitle>
          <div className="space-y-3">
            <Field label="Full name *"><input className={inputCls} value={form.name} onChange={set("name")} placeholder="e.g. Jane Doe" /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Email"><input className={inputCls} value={form.email} onChange={set("email")} /></Field>
              <Field label="Phone"><input className={inputCls} value={form.phone} onChange={set("phone")} /></Field>
            </div>
            <Field label="Company / School"><input className={inputCls} value={form.org} onChange={set("org")} /></Field>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Chess experience">
                <select className={selectCls} value={form.chessExp} onChange={set("chessExp")}>
                  {EXPERIENCE_LEVELS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </Field>
              <Field label="UNO experience">
                <select className={selectCls} value={form.unoExp} onChange={set("unoExp")}>
                  {EXPERIENCE_LEVELS.map((l) => <option key={l}>{l}</option>)}
                </select>
              </Field>
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Field label="Dietary needs"><input className={inputCls} value={form.dietary} onChange={set("dietary")} /></Field>
              <Field label="Emergency contact"><input className={inputCls} value={form.emergency} onChange={set("emergency")} /></Field>
            </div>
            <Btn className="w-full" onClick={submit} disabled={!form.name.trim() || !state.event.registrationOpen}>
              {state.event.registrationOpen ? "Register" : "Registration closed"}
            </Btn>
            {savedFlash && <p className="text-center text-sm font-bold text-emerald-300">✓ Registered — duplicates auto-checked</p>}
          </div>
        </Card>

        {/* Event settings */}
        <Card>
          <SectionTitle>Event Settings</SectionTitle>
          {can("director") ? (
            <div className="space-y-3">
              <Field label="Event name">
                <input className={inputCls} value={state.event.name} onChange={(e) => act({ type: "updateEvent", patch: { name: e.target.value } })} />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Venue">
                  <input className={inputCls} value={state.event.venue} onChange={(e) => act({ type: "updateEvent", patch: { venue: e.target.value } })} />
                </Field>
                <Field label="Date">
                  <input type="date" className={inputCls} value={state.event.date} onChange={(e) => act({ type: "updateEvent", patch: { date: e.target.value } })} />
                </Field>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Chess minutes / player">
                  <input
                    type="number"
                    min={1}
                    max={60}
                    className={inputCls}
                    value={state.event.chessMinutes ?? 5}
                    onChange={(e) => act({ type: "updateEvent", patch: { chessMinutes: Math.max(1, Number(e.target.value) || 5) } })}
                  />
                </Field>
                <Field label="Increment (seconds)">
                  <input
                    type="number"
                    min={0}
                    max={30}
                    className={inputCls}
                    value={state.event.chessIncrementSeconds ?? 0}
                    onChange={(e) => act({ type: "updateEvent", patch: { chessIncrementSeconds: Math.max(0, Number(e.target.value) || 0) } })}
                    title="Gameplay.md uses sudden death (0). Increment is reserved for future use."
                  />
                </Field>
              </div>
              <p className="text-[11px] text-slate-500">Default is 5+0 sudden death per Gameplay.md. Built-in clocks are optional — boards may use their own apps.</p>
              <div className="flex items-center justify-between rounded-2xl border border-slate-200/10 bg-slate-900/70 px-4 py-3">
                <span className="text-sm font-bold uppercase tracking-[0.12em] text-white">Registration open</span>
                <Btn small variant={state.event.registrationOpen ? "success" : "ghost"}
                  onClick={() => act({ type: "updateEvent", patch: { registrationOpen: !state.event.registrationOpen } })}>
                  {state.event.registrationOpen ? "Open" : "Closed"}
                </Btn>
              </div>
              <div className="flex flex-wrap gap-2 border-t border-slate-200/10 pt-3">
                <Btn small variant="ghost" onClick={() => act({ type: "loadSeed" })} title="Load made-up sample data (7 teams + 3 reserves)">
                  Load sample data
                </Btn>
                <Btn small variant="danger" onClick={() => setConfirmReset(true)}>Reset event</Btn>
              </div>
            </div>
          ) : (
            <p className="text-sm text-zinc-500">Only the Event Director can edit event settings.</p>
          )}
        </Card>
      </div>

      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset entire event?">
        <p className="mb-4 text-sm text-zinc-400">
          This clears all participants, teams, pods, matches and results. The audit log is also reset. This cannot be undone.
        </p>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setConfirmReset(false)}>Cancel</Btn>
          <Btn variant="danger" onClick={() => { act({ type: "resetAll" }); setConfirmReset(false); }}>Yes, reset everything</Btn>
        </div>
      </Modal>
    </div>
  );
}

function Row({ p }: { p: Participant }) {
  const { state, act, can } = useStore();
  const team = participantTeam(state, p.id);
  return (
    <tr className="border-b border-slate-200/6">
      <td className="py-2 pr-3">
        <div className="font-semibold text-white">{p.name}</div>
        <div className="text-xs text-slate-500">{p.org || p.email || ""}</div>
      </td>
      <td className="py-2 pr-3 text-xs text-slate-300">{p.chessExp} / {p.unoExp}</td>
      <td className="py-2 pr-3">
        <div className="flex flex-wrap gap-1">
          {team ? <Badge color="green">In {team.name}</Badge>
            : p.pool === "reserve" ? <Badge color="blue">Reserve</Badge>
            : <Badge color="yellow">Unassigned</Badge>}
          {p.checkin === "in" && <Badge color="green">✓ In</Badge>}
          {p.checkin === "absent" && <Badge color="red">Absent</Badge>}
          {p.flagged && <Badge color="red">Dup?</Badge>}
        </div>
      </td>
      <td className="max-w-[220px] py-2 pr-3 text-xs text-slate-500">{p.notes}</td>
      <td className="py-2">
        {!team && can("manageParticipants") && (
          <Btn
            small
            variant="ghost"
            onClick={() => act({ type: "updateParticipant", id: p.id, patch: { pool: p.pool === "reserve" ? "unassigned" : "reserve" } })}
          >
            {p.pool === "reserve" ? "→ Unassigned" : "→ Reserve"}
          </Btn>
        )}
      </td>
    </tr>
  );
}
