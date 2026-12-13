import React, { useState } from "react";
import { useStore } from "../store";
import { PLAYER_ROLES, type Participant, type PlayerRole, type Team } from "../types";
import { startBlockers, startWarnings, teamStatus } from "../logic/teams";
import { podPlan } from "../logic/pods";
import { Badge, Btn, Card, EmptyNote, Modal, SectionTitle, inputCls, statusColor } from "../ui";

export default function TeamBuilder() {
  const { state, act, can } = useStore();
  const [showReserve, setShowReserve] = useState(false);
  const [newTeamName, setNewTeamName] = useState("");
  const [fillTeamId, setFillTeamId] = useState<string | null>(null);
  const [confirmStart, setConfirmStart] = useState(false);
  const [shuffle, setShuffle] = useState(true);

  const editable = state.stage === "setup" && can("manageTeams");
  const active = state.participants.filter((p) => !p.duplicateOf);
  const assignedIds = new Set(state.teams.flatMap((t) => t.playerIds));
  const unassigned = active.filter((p) => !assignedIds.has(p.id) && p.pool === "unassigned");
  const reserve = active.filter((p) => !assignedIds.has(p.id) && p.pool === "reserve");
  const blockers = startBlockers(state);
  const warnings = startWarnings(state);
  const plan = podPlan(state.teams.length);
  const confirmedTeams = state.teams.filter((t) => teamStatus(t, state.event.playersPerTeam) === "Confirmed").length;
  const totalSlots = state.teams.length * state.event.playersPerTeam;
  const filledSlots = state.teams.reduce((sum, t) => sum + t.playerIds.length, 0);

  const onDropToPool = (e: React.DragEvent) => {
    e.preventDefault();
    const pid = e.dataTransfer.getData("text/pid");
    const fromTeam = e.dataTransfer.getData("text/fromTeam");
    if (pid && fromTeam && editable) act({ type: "removeFromTeam", teamId: fromTeam, pid });
  };

  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {[
          ["Ready Teams", `${confirmedTeams}/${state.teams.length || 0}`, "text-emerald-300"],
          ["Filled Slots", `${filledSlots}/${totalSlots || 0}`, "text-white"],
          ["Unassigned Pool", unassigned.length, "text-amber-200"],
          ["Reserve Pool", reserve.length, "text-sky-200"],
        ].map(([label, value, tone]) => (
          <Card key={String(label)} className="bg-slate-900/70">
            <div className={`text-3xl font-black ${tone}`}>{value}</div>
            <div className="mt-1 text-[11px] font-black uppercase tracking-[0.18em] text-slate-400">{label}</div>
          </Card>
        ))}
      </div>

      <Card className="overflow-hidden p-0">
        <div className="border-b border-slate-200/8 bg-gradient-to-r from-blue-600/15 via-red-500/10 to-emerald-500/15 px-5 py-5">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-300">Team Builder</p>
              <h2 className="mt-1 text-2xl font-black uppercase tracking-[0.08em] text-white">Build balanced teams fast</h2>
              <p className="mt-2 max-w-3xl text-sm text-slate-300">
                Keep the player pool on the left, fill team cards on the right, and use the green launch button only after every team is confirmed.
              </p>
            </div>
            <div className="rounded-[1.4rem] border border-slate-200/10 bg-slate-950/70 px-4 py-3 text-sm text-slate-200">
              <div className="font-black uppercase tracking-[0.14em] text-white">Pod Plan</div>
              <div className="mt-1">
                {plan ? `${state.teams.length} teams to ${plan.join(" / ")}` : "Add teams to generate pods"}
              </div>
              {plan?.includes(2) && <div className="mt-1 text-xs text-amber-200">2-team pods play Best-of-3.</div>}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 px-5 py-4">
          <div className="flex min-w-[260px] flex-1 flex-wrap items-center gap-2">
            <input
              className={inputCls + " min-w-[220px] flex-1"}
              placeholder="New team name"
              value={newTeamName}
              onChange={(e) => setNewTeamName(e.target.value)}
              disabled={!editable}
            />
            <Btn
              variant="ghost"
              disabled={!editable || !newTeamName.trim()}
              onClick={() => { act({ type: "createTeam", name: newTeamName.trim() }); setNewTeamName(""); }}
            >
              + Team
            </Btn>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Btn
              variant="ghost"
              disabled={!editable || unassigned.length === 0}
              onClick={() => act({ type: "autoCreateTeams", mode: "order" })}
              title="Bulk-assign the Unassigned Pool in registration order (skips pending duplicates)"
            >
              Auto-create (reg. order)
            </Btn>
            <Btn
              variant="ghost"
              disabled={!editable || unassigned.length === 0}
              onClick={() => act({ type: "autoCreateTeams", mode: "random" })}
            >
              Auto-create (random)
            </Btn>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 rounded-full border border-slate-200/10 bg-slate-900/70 px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
              <input type="checkbox" checked={shuffle} onChange={(e) => setShuffle(e.target.checked)} />
              Shuffle pods
            </label>
            <div title={blockers.length ? `Blocked:\n• ${blockers.join("\n• ")}` : warnings.length ? `Will start with warnings:\n• ${warnings.join("\n• ")}` : "All checks passed"}>
              <Btn
                variant="success"
                disabled={state.stage !== "setup" || blockers.length > 0 || !can("director")}
                onClick={() => setConfirmStart(true)}
              >
                Start Tournament
              </Btn>
            </div>
          </div>
        </div>

        {blockers.length > 0 && state.stage === "setup" && (
          <div className="mx-5 mb-5 rounded-2xl border border-red-400/35 bg-red-400/10 px-4 py-3 text-sm text-red-100">
            <b>Blocking start:</b> {blockers.join(" · ")}
          </div>
        )}
        {blockers.length === 0 && warnings.length > 0 && state.stage === "setup" && (
          <div className="mx-5 mb-5 rounded-2xl border border-amber-300/35 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
            <b>You can start now</b> — rosters can be filled while pods run (Check-In → swap, or Team Builder before start). Open items: {warnings.join(" · ")}
          </div>
        )}
        {state.stage !== "setup" && (
          <div className="mx-5 mb-5 rounded-2xl border border-sky-300/35 bg-sky-400/10 px-4 py-3 text-sm text-sky-100">
            Tournament is live — team structure is locked. The Event Director can still fill empty slots ("Fill Gap" on a team card),
            set captains/roles, and swap players from the Check-In screen. All changes are audited.
          </div>
        )}
      </Card>

      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <Card className="h-fit lg:sticky lg:top-32">
          <div onDragOver={(e) => e.preventDefault()} onDrop={onDropToPool}>
            <SectionTitle
              right={
                <label className="flex items-center gap-2 rounded-full border border-slate-200/10 bg-slate-900/65 px-3 py-2 text-xs font-bold uppercase tracking-[0.14em] text-slate-300">
                  <input type="checkbox" checked={showReserve} onChange={(e) => setShowReserve(e.target.checked)} />
                  Show Reserve
                </label>
              }
            >
              Unassigned Pool ({unassigned.length})
            </SectionTitle>
            <p className="mb-3 text-xs text-slate-400">Drag a player onto a team slot. Drop players back here to unassign them.</p>
            <div className="space-y-2">
              {unassigned.length === 0 && <EmptyNote>Pool is empty</EmptyNote>}
              {unassigned.map((p) => <PoolCard key={p.id} p={p} draggable={editable} />)}
            </div>
            {showReserve && (
              <>
                <h3 className="mb-2 mt-5 text-sm font-black uppercase tracking-[0.12em] text-sky-200">Reserve Pool ({reserve.length})</h3>
                <div className="space-y-2">
                  {reserve.length === 0 && <EmptyNote>No reserves</EmptyNote>}
                  {reserve.map((p) => <PoolCard key={p.id} p={p} draggable={editable} reserve />)}
                </div>
              </>
            )}
          </div>
        </Card>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {state.teams.length === 0 && (
            <EmptyNote>No teams yet. Create one, or use Auto-create to bulk-assign the pool.</EmptyNote>
          )}
          {state.teams.map((t) => (
            <TeamCard key={t.id} team={t} editable={editable} onFillGap={() => setFillTeamId(t.id)} />
          ))}
        </div>
      </div>

      <Modal open={!!fillTeamId} onClose={() => setFillTeamId(null)} title={`Fill gap — ${state.teams.find((t) => t.id === fillTeamId)?.name ?? ""}`}>
        <p className="mb-3 text-sm text-slate-300">Unassigned pool is listed first, then Reserve. Pick a player to patch the missing slot.</p>
        <div className="max-h-96 space-y-1.5 overflow-y-auto">
          {[...unassigned.map((p) => ({ p, res: false })), ...reserve.map((p) => ({ p, res: true }))].map(({ p, res }) => (
            <button
              key={p.id}
              className="flex w-full items-center justify-between rounded-2xl border border-slate-200/10 bg-slate-900/70 px-4 py-3 text-left hover:border-emerald-400/45"
              onClick={() => { if (fillTeamId) act({ type: "addToTeam", teamId: fillTeamId, pid: p.id }); setFillTeamId(null); }}
            >
              <span className="font-semibold text-white">{p.name}</span>
              <Badge color={res ? "blue" : "yellow"}>{res ? "Reserve" : "Unassigned"}</Badge>
            </button>
          ))}
          {unassigned.length + reserve.length === 0 && <EmptyNote>No available players in either pool.</EmptyNote>}
        </div>
      </Modal>

      <Modal open={confirmStart} onClose={() => setConfirmStart(false)} title="Start tournament?">
        <p className="mb-2 text-sm text-slate-200">
          {state.teams.length} teams to pods of <b>{plan?.join(" / ")}</b>
          {plan?.includes(2) && " — each 2-team pod plays a Best-of-3 series"}.
        </p>
        {warnings.length > 0 && (
          <div className="mb-3 rounded-2xl border border-amber-300/35 bg-amber-300/10 px-4 py-3 text-xs text-amber-100">
            <b>Starting with incomplete rosters:</b>
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {warnings.map((w) => <li key={w}>{w}</li>)}
            </ul>
            <p className="mt-2 text-amber-200/80">
              After start, the Event Director fills gaps via Check-In → "Swap in reserve" (audited).
            </p>
          </div>
        )}
        <p className="mb-4 text-xs text-slate-400">
          Pod assignment will be {shuffle ? "randomized" : "in team creation order"}. Fixtures are generated automatically; team editing locks.
        </p>
        <div className="flex justify-end gap-2">
          <Btn variant="ghost" onClick={() => setConfirmStart(false)}>Cancel</Btn>
          <Btn variant="success" onClick={() => { act({ type: "startTournament", shuffle }); setConfirmStart(false); }}>
            Generate pods & fixtures
          </Btn>
        </div>
      </Modal>
    </div>
  );
}

function PoolCard({ p, draggable, reserve }: { p: Participant; draggable: boolean; reserve?: boolean }) {
  return (
    <div
      draggable={draggable}
      onDragStart={(e) => { e.dataTransfer.setData("text/pid", p.id); }}
      className={`rounded-2xl border px-4 py-3 text-sm ${draggable ? "cursor-grab active:cursor-grabbing" : ""} ${
        reserve ? "border-sky-400/20 bg-sky-400/10" : "border-slate-200/10 bg-white/95 text-slate-950"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className={`font-bold ${reserve ? "text-white" : "text-slate-950"}`}>{p.name}</span>
        <span className={`text-[10px] font-bold uppercase tracking-[0.14em] ${reserve ? "text-sky-100/80" : "text-slate-500"}`}>♟{p.chessExp[0]} 🃏{p.unoExp[0]}</span>
      </div>
      {p.notes && <div className={`mt-1 text-[11px] ${reserve ? "text-sky-100/70" : "text-slate-500"}`}>{p.notes}</div>}
    </div>
  );
}

function TeamCard({ team, editable, onFillGap }: { team: Team; editable: boolean; onFillGap: () => void }) {
  const { state, act, can } = useStore();
  const ppt = state.event.playersPerTeam;
  const status = teamStatus(team, ppt);
  // Directors may keep filling rosters and fixing captain/roles after the tournament starts.
  const liveFill = state.stage !== "setup" && can("director");
  const rosterEditable = editable || liveFill;
  const players = team.playerIds
    .map((id) => state.participants.find((p) => p.id === id))
    .filter((p): p is Participant => !!p);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(team.name);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const pid = e.dataTransfer.getData("text/pid");
    if (pid && editable) act({ type: "addToTeam", teamId: team.id, pid });
  };

  return (
    <Card className={`flex flex-col gap-3 ${status === "Partial" ? "border-amber-400/45" : status === "Confirmed" ? "border-emerald-400/35" : "border-slate-200/10"}`}>
      <div onDragOver={(e) => e.preventDefault()} onDrop={onDrop} className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2">
          {renaming ? (
            <input
              className={inputCls + " py-1 text-sm"}
              value={name}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onBlur={() => { act({ type: "renameTeam", id: team.id, name: name.trim() || team.name }); setRenaming(false); }}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
          ) : (
            <h3
              className="cursor-pointer text-lg font-black uppercase tracking-[0.06em] text-white"
              title={editable ? "Click to rename" : undefined}
              onClick={() => editable && setRenaming(true)}
            >
              {team.name}
            </h3>
          )}
          <div className="flex items-center gap-1.5">
            <Badge color={statusColor(status)}>
              {status}{status === "Partial" && ` — needs ${ppt - players.length}`}
            </Badge>
            {editable && (
              <button className="rounded-xl px-2 py-1 text-slate-500 hover:bg-slate-800 hover:text-red-300" title="Delete team" onClick={() => act({ type: "deleteTeam", id: team.id })}>
                ✕
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 text-xs">
          <span className="font-black uppercase tracking-[0.16em] text-slate-400">Captain</span>
          <select
            className="flex-1 rounded-xl border border-slate-200/10 bg-slate-900/80 px-3 py-2 text-xs font-semibold text-white"
            value={team.captainId ?? ""}
            disabled={!rosterEditable}
            onChange={(e) => act({ type: "setCaptain", teamId: team.id, pid: e.target.value || null })}
          >
            <option value="">— not set —</option>
            {players.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </div>

        <div className="space-y-2">
          {players.map((p) => (
            <div
              key={p.id}
              draggable={editable}
              onDragStart={(e) => {
                e.dataTransfer.setData("text/pid", p.id);
                e.dataTransfer.setData("text/fromTeam", team.id);
              }}
              className={`flex items-center gap-2 rounded-2xl border border-slate-200/10 bg-slate-900/85 px-3 py-3 ${editable ? "cursor-grab" : ""}`}
            >
              <span className="flex-1 truncate text-sm font-semibold text-white">
                {team.captainId === p.id && <span title="Captain">© </span>}
                {p.name}
                {p.checkin === "absent" && <Badge color="red">Absent</Badge>}
              </span>
              <select
                className="rounded-xl border border-slate-200/10 bg-slate-950 px-2 py-2 text-[11px] font-bold text-white"
                value={team.roles[p.id] ?? ""}
                disabled={!rosterEditable}
                onChange={(e) => act({ type: "setPlayerRole", teamId: team.id, pid: p.id, role: e.target.value as PlayerRole })}
              >
                <option value="">role?</option>
                {PLAYER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
              </select>
              {editable && (
                <button className="rounded-lg px-2 py-1 text-slate-500 hover:bg-slate-800 hover:text-red-300" title="Remove (returns to Unassigned)" onClick={() => act({ type: "removeFromTeam", teamId: team.id, pid: p.id })}>
                  ✕
                </button>
              )}
            </div>
          ))}
          {Array.from({ length: Math.max(0, ppt - players.length) }).map((_, i) => (
            <div key={i} className="rounded-2xl border border-dashed border-slate-200/12 bg-slate-950/35 px-3 py-4 text-center text-xs font-semibold uppercase tracking-[0.12em] text-slate-500">
              Empty slot — drag a player here
            </div>
          ))}
        </div>

        {(status === "Partial" || status === "Empty") && rosterEditable && (
          <Btn small variant="warn" onClick={onFillGap}>Fill Gap (pool / reserve)</Btn>
        )}
        {team.notes && <p className="text-[11px] text-slate-500">{team.notes}</p>}
      </div>
    </Card>
  );
}
