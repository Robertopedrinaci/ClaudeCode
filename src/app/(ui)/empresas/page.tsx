"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { useApi } from "@/lib/ui/hooks";
import type { CompanyList, Stats } from "@/lib/ui/types";
import { Empty, ErrorBox, PageHead, Score, StageBadge } from "@/components/ui";
import { host, serviceLabel } from "@/lib/ui/format";
import { CRM_STAGES, CRM_STAGE_LABELS, SERVICES, SERVICE_LABELS } from "@/lib/types";

const empty = { q: "", niche: "", location: "", minScore: "", minOpportunities: "", problem: "", service: "", stage: "", minRating: "", minReviews: "" };
const SORTABLE = new Set(["name", "score", "opportunities", "rating", "reviews"]);
const COLS: [string, string][] = [["name", "Empresa"], ["location", "Ubicación"], ["score", "Puntuación"], ["opportunities", "Oport."], ["service", "Servicio principal"], ["rating", "Valoración"], ["reviews", "Reseñas"], ["stage", "Estado"]];

export default function Companies() {
  const [f, setF] = useState(empty);
  useEffect(() => { const q = new URLSearchParams(window.location.search); const n = q.get("niche"), l = q.get("location"); if (n || l) setF((x) => ({ ...x, niche: n ?? "", location: l ?? "" })); }, []);
  const [sort, setSort] = useState("score"); const [order, setOrder] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const qs = new URLSearchParams({ sort, order, page: String(page), pageSize: "25" });
  Object.entries(f).forEach(([k, v]) => v && qs.set(k, v));
  const stats = useApi<Stats>("/api/stats");
  const { data, error, loading } = useApi<CompanyList>(`/api/companies?${qs}`);
  const set = (k: keyof typeof empty) => (e: { target: { value: string } }) => { setF({ ...f, [k]: e.target.value }); setPage(1); };
  const th = (k: string) => { if (sort === k) setOrder(order === "asc" ? "desc" : "asc"); else { setSort(k); setOrder("desc"); } };
  const active = Object.values(f).some(Boolean);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.pageSize)) : 1;
  return (
    <>
      <PageHead title="Empresas" sub={data ? `${data.total} resultados` : undefined} actions={<Link href="/busquedas" className="btn primary">Nueva búsqueda</Link>} />
      {error && <ErrorBox error={error} />}
      <section className="panel">
        <div className="filters">
          <L t="Nombre"><input value={f.q} onChange={set("q")} placeholder="Buscar…" /></L>
          <L t="Nicho"><input value={f.niche} onChange={set("niche")} /></L>
          <L t="Ubicación"><input value={f.location} onChange={set("location")} /></L>
          <L t="Problema detectado"><select value={f.problem} onChange={set("problem")}><option value="">Todos</option>{(stats.data?.topProblems ?? []).map((p) => <option key={p.type} value={p.type}>{p.label ?? p.type}</option>)}</select></L>
          <L t="Servicio recomendado"><select value={f.service} onChange={set("service")}><option value="">Todos</option>{SERVICES.map((s) => <option key={s} value={s}>{SERVICE_LABELS[s]}</option>)}</select></L>
          <L t="Estado CRM"><select value={f.stage} onChange={set("stage")}><option value="">Todos</option>{CRM_STAGES.map((s) => <option key={s} value={s}>{CRM_STAGE_LABELS[s]}</option>)}</select></L>
          <L t="Puntuación mín."><input type="number" min={0} max={100} value={f.minScore} onChange={set("minScore")} /></L>
          <L t="Oportunidades mín."><input type="number" min={0} value={f.minOpportunities} onChange={set("minOpportunities")} /></L>
          <L t="Valoración mín."><input type="number" min={0} max={5} step={0.1} value={f.minRating} onChange={set("minRating")} /></L>
          <L t="Reseñas mín."><input type="number" min={0} value={f.minReviews} onChange={set("minReviews")} /></L>
          <div style={{ alignSelf: "end" }}>{active && <button className="btn" onClick={() => { setF(empty); setPage(1); }}>Limpiar filtros</button>}</div>
        </div>
        {loading && !data ? <div className="empty">Cargando…</div> : data && data.items.length === 0 ? (
          active ? <Empty title="Ningún resultado con estos filtros" /> : <Empty title="Aún no hay empresas">Lanza una búsqueda para encontrar negocios reales. <Link className="link" href="/busquedas">Nueva búsqueda</Link></Empty>
        ) : data && (
          <table className="t">
            <thead><tr>{COLS.map(([k, l]) => <th key={k} className={SORTABLE.has(k) ? "sortable" : ""} onClick={SORTABLE.has(k) ? () => th(k) : undefined}>{l}{sort === k ? (order === "asc" ? " ↑" : " ↓") : ""}</th>)}</tr></thead>
            <tbody>{data.items.map((c) => (
              <tr key={c.id}>
                <td><Link className="cell-title" href={`/empresas/${c.id}`}>{c.name}</Link><div className="muted">{host(c.website) || "Sin web"}</div></td>
                <td>{c.city ?? "—"}<div className="muted">{c.niche}</div></td>
                <td><Score value={c.score} /></td>
                <td className="num">{c.opportunityCount ?? 0}</td>
                <td>{serviceLabel(c.topService)}</td>
                <td className="num">{c.rating ?? "—"}</td>
                <td className="num">{c.reviewCount ?? "—"}</td>
                <td><StageBadge stage={c.stage} /></td>
              </tr>))}</tbody>
          </table>
        )}
        {data && data.total > data.pageSize && (
          <div style={{ display: "flex", justifyContent: "space-between", padding: "10px 14px", borderTop: "1px solid var(--line)" }}>
            <span className="muted">Página {page} de {pages}</span>
            <span style={{ display: "flex", gap: 6 }}><button className="btn sm" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button><button className="btn sm" disabled={page >= pages} onClick={() => setPage(page + 1)}>Siguiente</button></span>
          </div>)}
      </section>
    </>
  );
}
function L({ t, children }: { t: string; children: React.ReactNode }) { return <label className="f">{t}{children}</label>; }
