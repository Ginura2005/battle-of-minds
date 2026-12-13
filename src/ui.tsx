import React from "react";

type BtnVariant = "primary" | "ghost" | "danger" | "success" | "warn";

const VARIANTS: Record<BtnVariant, string> = {
  primary: "border border-blue-300/20 bg-blue-600 text-white shadow-lg shadow-blue-950/40 hover:bg-blue-500",
  ghost: "border border-slate-200/10 bg-slate-950/55 text-slate-100 hover:border-slate-200/20 hover:bg-slate-800/80",
  danger: "border border-red-300/20 bg-red-600 text-white shadow-lg shadow-red-950/30 hover:bg-red-500",
  success: "border border-emerald-300/20 bg-emerald-500 text-slate-950 shadow-lg shadow-emerald-950/40 hover:bg-emerald-400",
  warn: "border border-amber-300/20 bg-amber-400 text-slate-950 shadow-lg shadow-amber-950/30 hover:bg-amber-300",
};

export function Btn({
  children, onClick, variant = "primary", disabled, title, className = "", small,
}: {
  children: React.ReactNode;
  onClick?: () => void;
  variant?: BtnVariant;
  disabled?: boolean;
  title?: string;
  className?: string;
  small?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`${VARIANTS[variant]} ${small ? "min-h-9 px-3 py-2 text-xs" : "min-h-11 px-4 py-3 text-sm"}
        rounded-2xl font-bold tracking-wide transition-all disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </button>
  );
}

const BADGE_COLORS: Record<string, string> = {
  green: "border-emerald-400/35 bg-emerald-400/12 text-emerald-200",
  yellow: "border-amber-300/40 bg-amber-300/12 text-amber-100",
  red: "border-red-400/35 bg-red-400/12 text-red-100",
  blue: "border-sky-400/35 bg-sky-400/12 text-sky-100",
  gray: "border-slate-200/15 bg-slate-100/5 text-slate-200",
  purple: "border-violet-400/35 bg-violet-400/12 text-violet-100",
};

export function Badge({ color = "gray", children }: { color?: string; children: React.ReactNode }) {
  return (
    <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.14em] ${BADGE_COLORS[color] ?? BADGE_COLORS.gray}`}>
      {children}
    </span>
  );
}

export function statusColor(status: string): string {
  switch (status) {
    case "Confirmed": return "green";
    case "Formed": return "blue";
    case "Partial": return "yellow";
    case "Empty": return "gray";
    default: return "gray";
  }
}

export function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`rounded-[1.6rem] border border-slate-200/10 bg-slate-950/78 p-4 shadow-[0_22px_60px_rgba(2,6,23,0.35)] backdrop-blur-sm ${className}`}>
      {children}
    </div>
  );
}

export function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
      <h2 className="text-lg font-black tracking-[0.08em] text-white uppercase">{children}</h2>
      {right}
    </div>
  );
}

export function Modal({
  open, onClose, title, children, wide,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  wide?: boolean;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-950/80 p-3 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div
        className={`my-4 w-full sm:my-8 ${wide ? "max-w-4xl" : "max-w-xl"} rounded-[1.8rem] border border-slate-200/10 bg-slate-950/96 p-4 shadow-2xl sm:p-5`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h3 className="text-lg font-black uppercase tracking-[0.08em] text-white">{title}</h3>
          <button className="rounded-xl px-3 py-2 text-slate-400 hover:bg-slate-800 hover:text-white" onClick={onClose}>✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-[11px] font-black uppercase tracking-[0.18em] text-slate-300">{label}</span>
      {children}
    </label>
  );
}

export const inputCls =
  "w-full rounded-2xl border border-slate-200/10 bg-slate-900/85 px-4 py-3 text-sm text-white " +
  "placeholder:text-slate-500 focus:border-emerald-400 focus:outline-none focus:ring-2 focus:ring-emerald-400/20";

export const selectCls = inputCls + " appearance-none";

export function EmptyNote({ children }: { children: React.ReactNode }) {
  return <p className="rounded-2xl border border-dashed border-slate-200/12 bg-slate-950/45 p-5 text-center text-sm text-slate-400">{children}</p>;
}
