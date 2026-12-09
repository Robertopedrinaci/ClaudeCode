"use client";
import Link from "next/link";
import { useApi } from "@/lib/ui/hooks";
import type { Stats } from "@/lib/ui/types";
import { Bars, Empty, ErrorBox, PageHead } from "@/components/ui";
import { serviceLabel, stageLabel, fmtDate } from "@/lib/ui/format";
import { CRM_STAGES } from "@/lib/types";

export default function Dashboard() {
  const { data: s, error, loading } = useApi<Stats>("/api/stats");
  return (
    <>
      <PageHead title="Panel" sub="Estado del mercado analizado y del pipeline" actions={<><a href="/api/export/dashboard" className="btn" style={{ marginRight: 8 }}>Exportar HTML</a><Link href="/busquedas" className="btn primary">Nueva búsqueda</Link></>} />
      {error && <ErrorBox error={error} />}
      {loading && !s && <div className="muted">Cargando…</div>}
      {s && s.companies === 0 && <div className="panel"><Empty title="Aún no hay empresas">Lanza una búsqueda (nicho + ubicación) para empezar. <Link className="link" href="/busquedas">Ir a búsquedas</Link></Empty></div>}
      {s && s.companies > 0 && (
        <>
          <div className="kpis">
            <Kpi l="Empresas encontradas" v={s.companies} />
            <Kpi l="Empresas analizadas" v={s.analyzed} />
            <Kpi l="Oportunidades prioritarias" v={s.priority} />
            <Kpi l="En pipeline activo" v={s.pipeline.filter((p) => !["nueva", "analizada", "ganada", "perdida"].includes(p.stage)).reduce((a, p) => a + p.count, 0)} />
          </div>
          <div className="grid g2 top" style={{ marginBottom: 12 }}>
            <section className="panel"><header><h2>Distribución de puntuaciones</h2></header><div className="body">
              <Bars rows={s.scoreDistribution.map((d) => ({ label: d.bucket, value: d.count }))} empty="Sin empresas analizadas." /></div></section>
            <section className="panel"><header><h2>Estado del pipeline</h2></header><div className="body">
              <Bars rows={CRM_STAGES.map((st) => ({ label: stageLabel(st), value: s.pipeline.find((p) => p.stage === st)?.count ?? 0 }))} empty="" /></div></section>
            <section className="panel"><header><h2>Problemas más habituales</h2></header><div className="body">
              <Bars rows={s.topProblems.map((p) => ({ label: p.label ?? p.type, value: p.count }))} empty="Aún no se han detectado problemas." /></div></section>
            <section className="panel"><header><h2>Servicios con mayor oportunidad</h2></header><div className="body">
              <Bars rows={s.topServices.map((p) => ({ label: serviceLabel(p.service), value: p.count }))} empty="Sin datos todavía." /></div></section>
          </div>
          <section className="panel"><header><h2>Actividad reciente</h2></header>
            {s.recent.length === 0 ? <Empty title="Sin actividad" /> :
              <table className="t"><tbody>{s.recent.map((r, i) => (
                <tr key={i}><td style={{ width: 170 }} className="muted">{fmtDate(r.at)}</td><td>{r.companyId ? <Link className="link" href={`/empresas/${r.companyId}`}>{r.text}</Link> : r.text}</td></tr>))}</tbody></table>}
          </section>
        </>
      )}
    </>
  );
}
function Kpi({ l, v }: { l: string; v: number }) { return <div className="kpi"><div className="v num">{v}</div><div className="l">{l}</div></div>; }
