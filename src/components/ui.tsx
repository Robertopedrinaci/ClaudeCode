import type { ReactNode } from "react";
import { stageLabel } from "@/lib/ui/format";

export function Score({ value }: { value?: number | null }) {
  if (value == null) return <span className="faint">Sin analizar</span>;
  return <span className="score"><b>{Math.round(value)}</b><span className="bar"><i style={{ width: `${Math.min(100, value)}%` }} /></span></span>;
}
export function StageBadge({ stage }: { stage: string }) {
  const cls = stage === "ganada" ? "ok" : stage === "perdida" ? "" : stage === "prioritaria" ? "accent" : "";
  return <span className={`badge ${cls}`}>{stageLabel(stage)}</span>;
}
export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="empty"><b>{title}</b>{children}</div>;
}
export function ErrorBox({ error }: { error: string }) { return <div className="error">No se pudo cargar: {error}</div>; }
export function PageHead({ title, sub, actions }: { title: string; sub?: string; actions?: ReactNode }) {
  return <div className="pagehead"><div><h1>{title}</h1>{sub && <div className="sub">{sub}</div>}</div><div>{actions}</div></div>;
}
export function Bars({ rows, empty }: { rows: { label: string; value: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  if (!rows.length) return <div className="muted">{empty}</div>;
  return <div>{rows.map((r) => (
    <div className="hbar" key={r.label}><div><div>{r.label}</div><div className="tr"><i style={{ width: `${(r.value / max) * 100}%` }} /></div></div><b className="num" style={{ textAlign: "right" }}>{r.value}</b></div>
  ))}</div>;
}
