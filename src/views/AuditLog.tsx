import React, { useState } from "react";
import { useStore } from "../store";
import { Badge, Card, EmptyNote, SectionTitle, inputCls } from "../ui";

const ACTOR_COLORS: Record<string, string> = {
  "Event Director": "purple",
  "Score Manager": "blue",
  "Chess Volunteer": "yellow",
  "UNO Volunteer": "yellow",
  "Registration Volunteer": "gray",
};

export default function AuditLog() {
  const { state } = useStore();
  const [q, setQ] = useState("");
  const query = q.trim().toLowerCase();
  const entries = state.audit.filter(
    (e) => !query || e.action.toLowerCase().includes(query) || e.detail.toLowerCase().includes(query),
  );

  return (
    <Card className="overflow-hidden p-0">
      <div className="border-b border-slate-200/8 bg-gradient-to-r from-red-500/8 via-blue-600/10 to-slate-950 px-5 py-5">
        <p className="text-[11px] font-black uppercase tracking-[0.2em] text-slate-300">Audit Trail</p>
        <h2 className="mt-1 text-2xl font-black uppercase tracking-[0.08em] text-white">Every critical action is visible</h2>
      </div>
      <div className="p-5">
      <SectionTitle
        right={<input className={inputCls + " w-full sm:w-64"} placeholder="Filter log…" value={q} onChange={(e) => setQ(e.target.value)} />}
      >
        Audit Log ({state.audit.length} entries)
      </SectionTitle>
      <p className="mb-3 text-xs text-slate-500">
        Every score save, unlock, merge, roster change and check-in is recorded here with who did it and when. Nothing is silently overwritten.
      </p>
      {entries.length === 0 ? (
        <EmptyNote>No entries{query ? " match the filter" : " yet"}.</EmptyNote>
      ) : (
        <div className="space-y-1.5">
          {entries.map((e) => (
            <div key={e.id} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 rounded-2xl border border-slate-200/8 bg-slate-900/60 px-4 py-3 text-sm">
              <span className="font-mono text-xs text-slate-500">{new Date(e.ts).toLocaleTimeString()}</span>
              <Badge color={ACTOR_COLORS[e.actor] ?? "gray"}>{e.actor}</Badge>
              <span className="font-bold text-white">{e.action}</span>
              <span className="text-slate-400">{e.detail}</span>
            </div>
          ))}
        </div>
      )}
      </div>
    </Card>
  );
}
