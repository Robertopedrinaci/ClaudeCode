"use client";
import { useState } from "react";
import { api } from "@/lib/ui/api";
import { fmtDate } from "@/lib/ui/format";

export interface MessageView { id: string; channel: "email" | "linkedin" | "whatsapp"; subject: string | null; body: string; engine: string | null; createdAt: string }
const CH: Record<string, string> = { email: "Email", linkedin: "LinkedIn", whatsapp: "WhatsApp" };
const engineLabel = (e: string | null) => !e ? "" : e.startsWith("llm") ? `IA (${e.split(":")[1]?.replace("+editado", "") ?? "Claude"})${e.endsWith("+editado") ? " · editado" : ""}` : `Reglas${e.endsWith("+editado") ? " · editado" : ""}`;

function MessageCard({ m, onChange }: { m: MessageView; onChange: () => void }) {
  const [edit, setEdit] = useState(false); const [body, setBody] = useState(m.body); const [subject, setSubject] = useState(m.subject ?? "");
  const [copied, setCopied] = useState(false); const [err, setErr] = useState<string | null>(null);
  const text = m.channel === "email" && m.subject ? `Asunto: ${m.subject}\n\n${m.body}` : m.body;
  async function copy() { try { await navigator.clipboard.writeText(text); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { setErr("No se pudo copiar; selecciona el texto manualmente."); } }
  async function save() { try { await api(`/api/messages/${m.id}`, { method: "PATCH", body: JSON.stringify({ body, subject: m.channel === "email" ? subject : undefined }) }); setEdit(false); onChange(); } catch (e) { setErr((e as Error).message); } }
  async function del() { try { await api(`/api/messages/${m.id}`, { method: "DELETE" }); onChange(); } catch (e) { setErr((e as Error).message); } }
  return (
    <div className="opp">
      <h3>{CH[m.channel]}<span className="badge">{engineLabel(m.engine)}</span><span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>{fmtDate(m.createdAt)}</span></h3>
      {edit ? (<div style={{ display: "grid", gap: 6 }}>
        {m.channel === "email" && <input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Asunto" />}
        <textarea rows={m.channel === "email" ? 9 : 4} value={body} onChange={(e) => setBody(e.target.value)} />
        {m.channel === "linkedin" && <span className="muted">{body.length}/300 caracteres (límite de nota de conexión)</span>}
        <div><button className="btn primary sm" onClick={save} disabled={!body.trim()}>Guardar</button> <button className="btn sm" onClick={() => { setEdit(false); setBody(m.body); }}>Cancelar</button></div>
      </div>) : (<>
        {m.subject && <div style={{ fontWeight: 600, marginBottom: 4 }}>Asunto: {m.subject}</div>}
        <div style={{ whiteSpace: "pre-wrap" }}>{m.body}</div>
        <div style={{ marginTop: 8 }}><button className="btn sm" onClick={copy}>{copied ? "Copiado" : "Copiar"}</button> <button className="btn sm" onClick={() => setEdit(true)}>Editar</button> <button className="btn sm" onClick={del}>Eliminar</button></div>
      </>)}
      {err && <div className="error">{err}</div>}
    </div>
  );
}

export function MessagesPanel({ companyId, messages, analyzed, onChange }: { companyId: string; messages: MessageView[]; analyzed: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null); const [warn, setWarn] = useState<string | null>(null);
  async function gen() {
    setBusy(true); setErr(null); setWarn(null);
    try { const r = await api<{ warning: string | null }>(`/api/companies/${companyId}/messages/generate`, { method: "POST", body: "{}" }); setWarn(r.warning); onChange(); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  return (
    <section className="panel" id="mensajes"><header><h2>Mensajes de contacto</h2>
      <button className="btn primary sm" onClick={gen} disabled={busy || !analyzed} title={analyzed ? "" : "Analiza la empresa primero"}>{busy ? "Generando…" : messages.length ? "Generar nuevos" : "Generar mensajes"}</button></header>
      {err && <div className="error" style={{ margin: 12 }}>{err}</div>}
      {warn && <div className="muted" style={{ padding: "8px 12px" }}>{warn}</div>}
      {messages.length === 0 ? <div className="empty"><b>Sin mensajes</b>{analyzed ? "Genera versiones para email, LinkedIn y WhatsApp a partir de las evidencias del análisis." : "Analiza la empresa para poder generar mensajes."}</div>
        : messages.map((m) => <MessageCard key={m.id} m={m} onChange={onChange} />)}
    </section>
  );
}
