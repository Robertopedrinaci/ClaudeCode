"use client";
import { useState } from "react";
import { api } from "@/lib/ui/api";
import { fmtDate } from "@/lib/ui/format";

export interface ReportView { id: string; title: string; createdAt: string }

export function ReportPanel({ companyId, reports, analyzed, onChange }: { companyId: string; reports: ReportView[]; analyzed: boolean; onChange: () => void }) {
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function gen() {
    setBusy(true); setErr(null);
    try { await api(`/api/companies/${companyId}/reports/generate`, { method: "POST" }); onChange(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  async function del(id: string) { try { await api(`/api/reports/${id}`, { method: "DELETE" }); onChange(); } catch (e) { setErr((e as Error).message); } }
  return (
    <section className="panel" id="informe"><header><h2>Informe comercial</h2>
      <button className="btn primary sm" onClick={gen} disabled={busy || !analyzed} title={analyzed ? "" : "Analiza la empresa primero"}>{busy ? "Generando…" : "Generar informe"}</button></header>
      {err && <div className="error" style={{ margin: 12 }}>{err}</div>}
      {reports.length === 0 ? <div className="empty"><b>Sin informes</b>{analyzed ? "Genera un informe listo para enseñar al cliente y descárgalo en PDF." : "Analiza la empresa para poder generar el informe."}</div> : (
        <table className="t"><tbody>{reports.map((r) => (
          <tr key={r.id}><td>{r.title}<div className="muted" style={{ fontSize: 12 }}>{fmtDate(r.createdAt)}</div></td>
            <td className="r" style={{ whiteSpace: "nowrap" }}><a className="btn sm" href={`/api/reports/${r.id}/pdf`}>Descargar PDF</a> <button className="btn sm" onClick={() => del(r.id)}>Eliminar</button></td></tr>))}</tbody></table>)}
    </section>
  );
}
