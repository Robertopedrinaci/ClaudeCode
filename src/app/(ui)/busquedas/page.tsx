"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api } from "@/lib/ui/api";
import { useApi } from "@/lib/ui/hooks";
import type { ApiStatus, SearchRow } from "@/lib/ui/types";
import { Empty, ErrorBox, PageHead } from "@/components/ui";
import { fmtDate } from "@/lib/ui/format";

export default function Searches() {
  const [niche, setNiche] = useState(""); const [location, setLocation] = useState(""); const [limit, setLimit] = useState(20);
  const [busy, setBusy] = useState(false); const [err, setErr] = useState<string | null>(null);
  const list = useApi<{ items: SearchRow[] } | SearchRow[]>("/api/searches");
  const status = useApi<ApiStatus>("/api/status");
  const hasRunning = (Array.isArray(list.data) ? list.data : list.data?.items ?? []).some((r) => r.status === "running" || r.status === "pending");
  useEffect(() => { if (!hasRunning) return; const t = setInterval(list.reload, 4000); return () => clearInterval(t); }, [hasRunning, list.reload]);
  const rows = Array.isArray(list.data) ? list.data : list.data?.items ?? [];
  const providers = Object.entries(status.data?.providers ?? {});
  async function submit(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api("/api/searches", { method: "POST", body: JSON.stringify({ niche, location, count: limit }) }); list.reload(); }
    catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  }
  return (
    <>
      <PageHead title="Búsquedas" sub="Localiza negocios reales por nicho y ubicación y analízalos automáticamente" />
      {providers.some(([, p]) => !p.configured) && (
        <div className="note">Fuentes sin configurar: {providers.filter(([, p]) => !p.configured).map(([n, p]) => `${n}${p.envVar ? ` (${p.envVar})` : ""}`).join(", ")}. Los resultados dependerán de las fuentes disponibles.</div>)}
      <form className="panel" onSubmit={submit} style={{ marginBottom: 14 }}>
        <div className="body" style={{ display: "grid", gridTemplateColumns: "2fr 2fr 120px auto", gap: 10, alignItems: "end" }}>
          <label className="f">Tipo de negocio<input required value={niche} onChange={(e) => setNiche(e.target.value)} placeholder="Clínicas dentales" /></label>
          <label className="f">Ciudad o ubicación<input required value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Madrid" /></label>
          <label className="f">Nº empresas<input type="number" min={1} max={60} value={limit} onChange={(e) => setLimit(+e.target.value)} /></label>
          <button className="btn primary" disabled={busy}>{busy ? "Buscando…" : "Buscar y analizar"}</button>
        </div>
        {err && <div className="body" style={{ paddingTop: 0 }}><div className="error" style={{ margin: 0 }}>{err}</div></div>}
      </form>
      {list.error && <ErrorBox error={list.error} />}
      <section className="panel"><header><h2>Historial</h2><button className="btn sm" onClick={list.reload}>Actualizar</button></header>
        {rows.length === 0 ? <Empty title="Sin búsquedas todavía" /> :
          <table className="t"><thead><tr><th>Fecha</th><th>Búsqueda</th><th>Estado</th><th>Fuente</th><th className="r">Encontradas</th><th className="r">Analizadas</th><th /></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id}><td className="muted">{fmtDate(r.createdAt)}</td><td><b>{r.niche}</b> · {r.location}</td>
                <td><span className={`badge ${r.status === "failed" ? "danger" : r.status === "completed" ? "ok" : "accent"}`}>{({ completed: "Completada", running: "En curso", pending: "En cola", failed: "Fallida" } as Record<string, string>)[r.status] ?? r.status}</span>{r.error && <div className="muted">{r.error}</div>}{r.notes?.length ? <details className="muted"><summary>Notas ({r.notes.length})</summary>{r.notes.map((n, i) => <div key={i}>{n}</div>)}</details> : null}</td>
                <td>{r.provider === "osm" ? "OpenStreetMap" : r.provider === "google" ? "Google Places" : r.provider ?? "—"}</td><td className="r num">{r.found ?? "—"}</td><td className="r num">{r.analyzed ?? "—"}</td>
                <td className="r"><Link className="link" href={`/empresas?niche=${encodeURIComponent(r.niche)}&location=${encodeURIComponent(r.location)}`}>Ver empresas</Link></td></tr>))}</tbody></table>}
      </section>
    </>
  );
}
