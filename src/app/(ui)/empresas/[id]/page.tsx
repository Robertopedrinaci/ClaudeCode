"use client";
import Link from "next/link";
import { Fragment, use, useState } from "react";
import { api } from "@/lib/ui/api";
import { useApi } from "@/lib/ui/hooks";
import type { CompanyDetail } from "@/lib/ui/types";
import { Empty, ErrorBox, PageHead, StageBadge } from "@/components/ui";
import { CrmPanel, type CrmData } from "@/components/workflow/CrmPanel";
import { MessagesPanel, type MessageView } from "@/components/workflow/MessagesPanel";
import { ReportPanel, type ReportView } from "@/components/workflow/ReportPanel";
import { fmtDate, host, serviceLabel } from "@/lib/ui/format";

const ASSESS: Record<string, string> = { webQuality: "Calidad web", leadCapture: "Captación de leads", reputation: "Reputación", digitalPresence: "Presencia digital" };

export default function CompanyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: c, error, loading, reload } = useApi<CompanyDetail>(`/api/companies/${id}`);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  async function analyze() {
    setBusy(true); setErr(null);
    try { await api(`/api/companies/${id}/analyze`, { method: "POST" }); reload(); } catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  }
  if (error) return <ErrorBox error={error} />;
  if (loading && !c) return <div className="muted">Cargando…</div>;
  if (!c) return null;
  const s = c.scoreResult;
  const socials = Object.entries(c.socials ?? {});
  return (
    <>
      <div className="muted" style={{ marginBottom: 6 }}><Link className="link" href="/empresas">Empresas</Link> / {c.name}</div>
      <PageHead title={c.name} sub={[c.niche, c.city].filter(Boolean).join(" · ")}
        actions={<><StageBadge stage={c.stage} /> <button className="btn" onClick={analyze} disabled={busy} style={{ marginLeft: 8 }}>{busy ? "Analizando…" : c.opportunities.length || s ? "Reanalizar" : "Analizar"}</button></>} />
      {err && <div className="error">{err}</div>}
      <div style={{ display: "grid", gridTemplateColumns: "minmax(0,1fr) 320px", gap: 12, alignItems: "start" }}>
        <div className="grid">
          <section className="panel"><header><h2>Resumen del análisis</h2></header>
            <div className="body">{c.summary ? <p style={{ margin: 0 }}>{c.summary}</p> : <span className="muted">Esta empresa todavía no ha sido analizada.</span>}
              {c.assessment && Object.keys(c.assessment).length > 0 && <dl className="dl" style={{ marginTop: 10 }}>{Object.entries(c.assessment).map(([k, v]) => <Fragment key={k}><dt>{ASSESS[k] ?? k}</dt><dd>{typeof v === "string" ? v : (v as { rating?: string; notes?: string }).rating ? `${(v as { rating: string }).rating}. ${(v as { notes?: string }).notes ?? ""}` : JSON.stringify(v)}</dd></Fragment>)}</dl>}
              {c.analysisEngine && <div className="muted" style={{ marginTop: 8 }}>Analizado con {c.analysisEngine === "llm" ? `IA (${c.analysisModel ?? "Claude"})` : "motor de reglas"} · {fmtDate(c.lastAnalyzedAt ?? c.analyzedAt)}</div>}</div></section>

          <section className="panel"><header><h2>Oportunidades detectadas ({c.opportunities.length})</h2></header>
            {c.opportunities.length === 0 ? <Empty title="Sin oportunidades">{s ? "El análisis no encontró problemas justificables con la información disponible." : "Ejecuta el análisis para detectarlas."}</Empty> :
              c.opportunities.map((o) => (
                <div className="opp" key={o.id}>
                  <h3>{o.title}<span className={`badge ${o.impact === "alto" ? "accent" : ""}`}>Impacto {o.impact}</span><span className="badge">Confianza {o.confidence}</span></h3>
                  <div className="row"><span>Problema</span><span>{o.problem}</span></div>
                  <div className="row"><span>Evidencia</span><ul style={{ margin: 0, paddingLeft: 16 }}>{o.evidence.map((e, i) => <li key={i}>{e}</li>)}</ul></div>
                  <div className="row"><span>Consecuencia</span><span>{o.consequence}</span></div>
                  <div className="row"><span>Solución</span><span>{o.solution} <span className="muted">({serviceLabel(o.service)})</span></span></div>
                </div>))}
          </section>

          <section className="panel"><header><h2>Desglose de la puntuación</h2>{s && <span className="muted">Heurística, no una medida científica</span>}</header>
            {!s ? <Empty title="Sin puntuación" /> : (
              <table className="t"><thead><tr><th>Factor</th><th className="r">Peso</th><th className="r">Valor</th><th className="r">Puntos</th><th>Por qué</th></tr></thead>
                <tbody>{s.components.map((k) => (<tr key={k.key}><td>{k.label}</td><td className="r num">{k.weight}</td><td className="r num">{Math.round(k.value)}</td><td className="r num"><b>{k.points.toFixed(1)}</b></td><td className="muted">{k.explanation}</td></tr>))}
                  <tr><td><b>Total</b></td><td /><td /><td className="r num"><b>{Math.round(s.total)}</b></td><td className="muted">Confianza del análisis: {Math.round(s.confidence)}/100. {s.disclaimer}</td></tr></tbody></table>)}
          </section>

          {/* Huecos para el hilo de mensajes / informe / CRM */}
          <MessagesPanel companyId={id} messages={(c.messages ?? []) as MessageView[]} analyzed={!!c.summary} onChange={reload} />
          <ReportPanel companyId={id} reports={(c.reports ?? []) as ReportView[]} analyzed={!!c.summary} onChange={reload} />
        </div>

        <div className="grid">
          <section className="panel"><header><h2>Puntuación</h2></header><div className="body">
            {s ? <><div style={{ fontSize: 32, fontWeight: 650 }} className="num">{Math.round(s.total)}<span className="muted" style={{ fontSize: 14 }}> / 100</span></div><div className="muted">Prioridad {s.label.toLowerCase()}</div></> : <span className="muted">Sin analizar</span>}</div></section>
          <section className="panel"><header><h2>Datos de contacto</h2></header><div className="body">
            <dl className="dl">
              <dt>Web</dt><dd>{c.website ? <a className="link" href={c.website} target="_blank" rel="noreferrer">{host(c.website)}</a> : <span className="muted">No encontrada</span>}</dd>
              <dt>Teléfono</dt><dd>{c.phone ?? <span className="muted">No disponible</span>}</dd>
              <dt>Email</dt><dd>{c.email ?? <span className="muted">No disponible</span>}</dd>
              <dt>Dirección</dt><dd>{c.address ?? <span className="muted">No disponible</span>}</dd>
              <dt>Valoración</dt><dd>{c.rating != null ? `${c.rating} (${c.reviewCount ?? 0} reseñas)` : <span className="muted">No disponible</span>}</dd>
              <dt>Redes</dt><dd>{socials.length ? socials.map(([k, v]) => <div key={k}><a className="link" href={v} target="_blank" rel="noreferrer">{k}</a></div>) : <span className="muted">Ninguna detectada</span>}</dd>
              <dt>Horarios</dt><dd>{Array.isArray(c.openingHours) ? c.openingHours.map((h, i) => <div key={i}>{h}</div>) : c.openingHours ?? <span className="muted">No disponible</span>}</dd>
              <dt>Fuente</dt><dd>{c.sourceUrl ? <a className="link" href={c.sourceUrl} target="_blank" rel="noreferrer">{c.source}</a> : c.source ?? "—"}</dd>
            </dl>
            {c.missingFields?.length ? <div className="muted" style={{ marginTop: 8 }}>No entregado por la fuente: {c.missingFields.join(", ")}</div> : null}
          </div></section>
          <CrmPanel companyId={id} onChange={reload} data={{ stage: c.stage, owner: c.owner ?? null, nextAction: c.nextAction ?? null, followUpDate: c.followUpDate ?? null, notes: (c.notes ?? []) as unknown as CrmData["notes"] }} />
        </div>
      </div>
    </>
  );
}
