"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/ui/api";
import { CRM_STAGES, CRM_STAGE_LABELS } from "@/lib/types";
import { fmtDate } from "@/lib/ui/format";

export interface CrmData {
  stage: string; owner: string | null; nextAction: string | null; followUpDate: string | null;
  notes: { id: string; body: string; author: string | null; createdAt: string }[];
}

export function CrmPanel({ companyId, data, onChange }: { companyId: string; data: CrmData; onChange: () => void }) {
  const [form, setForm] = useState({ stage: data.stage, owner: data.owner ?? "", nextAction: data.nextAction ?? "", followUpDate: data.followUpDate ?? "" });
  const [note, setNote] = useState(""); const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [saved, setSaved] = useState(false);
  useEffect(() => setForm({ stage: data.stage, owner: data.owner ?? "", nextAction: data.nextAction ?? "", followUpDate: data.followUpDate ?? "" }), [data.stage, data.owner, data.nextAction, data.followUpDate]);
  const dirty = form.stage !== data.stage || form.owner !== (data.owner ?? "") || form.nextAction !== (data.nextAction ?? "") || form.followUpDate !== (data.followUpDate ?? "");
  const overdue = !!data.followUpDate && data.followUpDate < new Date().toISOString().slice(0, 10) && !["ganada", "perdida"].includes(data.stage);

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setErr(null);
    try { await fn(); onChange(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  const save = () => run(async () => {
    await api(`/api/companies/${companyId}/crm`, { method: "PATCH", body: JSON.stringify({ stage: form.stage, owner: form.owner.trim() || null, nextAction: form.nextAction.trim() || null, followUpDate: form.followUpDate || null }) });
    setSaved(true); setTimeout(() => setSaved(false), 2000);
  });
  const addNote = () => note.trim() && run(async () => { await api(`/api/companies/${companyId}/notes`, { method: "POST", body: JSON.stringify({ body: note.trim() }) }); setNote(""); });
  const f = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });

  return (
    <section className="panel" id="crm"><header><h2>CRM</h2>{overdue && <span className="badge accent">Seguimiento vencido</span>}</header>
      <div className="body" style={{ display: "grid", gap: 8 }}>
        <label>Estado<select value={form.stage} onChange={f("stage")}>{CRM_STAGES.map((s) => <option key={s} value={s}>{CRM_STAGE_LABELS[s]}</option>)}</select></label>
        <label>Responsable<input value={form.owner} onChange={f("owner")} placeholder="Nombre" maxLength={120} /></label>
        <label>Próxima acción<input value={form.nextAction} onChange={f("nextAction")} placeholder="Ej. Enviar email de presentación" maxLength={300} /></label>
        <label>Fecha de seguimiento<input type="date" value={form.followUpDate} onChange={f("followUpDate")} /></label>
        <div><button className="btn primary" onClick={save} disabled={busy || !dirty}>Guardar</button>{saved && <span className="muted" style={{ marginLeft: 8 }}>Guardado</span>}</div>
        {err && <div className="error">{err}</div>}
        <hr style={{ border: 0, borderTop: "1px solid var(--line)", width: "100%" }} />
        <label>Notas<textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Añadir una nota…" /></label>
        <div><button className="btn" onClick={addNote} disabled={busy || !note.trim()}>Añadir nota</button></div>
        {data.notes.map((n) => <div key={n.id} style={{ borderTop: "1px solid var(--line)", paddingTop: 6 }}><div style={{ whiteSpace: "pre-wrap" }}>{n.body}</div><div className="muted" style={{ fontSize: 12 }}>{fmtDate(n.createdAt)}{n.author ? ` · ${n.author}` : ""}</div></div>)}
      </div>
    </section>
  );
}
