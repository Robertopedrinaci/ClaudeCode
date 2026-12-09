import { dashboardStats, listCompanies } from "../db/repo";
import { mapCompanyListItem } from "../serialize";
import { PROBLEM_LABELS } from "../labels";
import { CRM_STAGES, CRM_STAGE_LABELS, SERVICE_LABELS, type Service } from "../types";

const esc = (s: unknown) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const fmt = (s: string) => new Date(s).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: "Europe/Madrid" });

function bars(rows: { label: string; value: number }[], empty: string) {
  if (!rows.length) return `<p class="muted">${esc(empty)}</p>`;
  const max = Math.max(1, ...rows.map((r) => r.value));
  return rows.map((r) => `<div class="hbar"><div>${esc(r.label)}<div class="tr"><i style="width:${(r.value / max) * 100}%"></i></div></div><b>${r.value}</b></div>`).join("");
}

/** Instantánea autocontenida del panel (CSS inline, sin JavaScript ni dependencias del servidor). */
export function buildDashboardHtml(): string {
  const s = dashboardStats();
  const top = listCompanies({ sort: "score", order: "desc", pageSize: 20 }).items.map(mapCompanyListItem);
  const active = s.pipeline.filter((p) => !["nueva", "analizada", "ganada", "perdida"].includes(p.stage)).reduce((a, p) => a + p.count, 0);
  const now = new Date().toISOString();
  const kpi = (l: string, v: number) => `<div class="kpi"><div class="v">${v}</div><div class="l">${l}</div></div>`;
  const panel = (t: string, b: string) => `<section class="panel"><header>${t}</header><div class="body">${b}</div></section>`;
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prospect Intelligence · Panel</title><style>
:root{--line:#e4e4e7;--muted:#71717a;--accent:#1d4ed8}*{box-sizing:border-box}body{margin:0;background:#f7f7f8;color:#18181b;font:13px/1.5 Inter,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:1180px;margin:0 auto;padding:24px 20px 48px}h1{font-size:18px;margin:0}.muted{color:var(--muted)}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);background:#fff;border-radius:8px;margin:16px 0 12px}.kpi{padding:12px 16px;border-right:1px solid var(--line)}.kpi:last-child{border:0}.kpi .v{font-size:24px;font-weight:650}.kpi .l{color:var(--muted);font-size:12px}
.grid{display:grid;grid-template-columns:1fr 1fr;gap:12px;align-items:start;margin-bottom:12px}.panel{background:#fff;border:1px solid var(--line);border-radius:8px;overflow-x:auto}.panel header{padding:10px 14px;border-bottom:1px solid var(--line);font-weight:650}.body{padding:14px}
.hbar{display:grid;grid-template-columns:1fr 40px;gap:8px;align-items:center;padding:4px 0}.hbar b{text-align:right}.tr{height:8px;background:#f0f0f2;border-radius:2px;margin-top:3px}.tr i{display:block;height:100%;background:var(--accent);border-radius:2px}
table{width:100%;border-collapse:collapse}th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);padding:7px 12px;border-bottom:1px solid var(--line);background:#fafafa;white-space:nowrap}td{padding:8px 12px;border-bottom:1px solid #f0f0f2}tr:last-child td{border:0}.r{text-align:right}
footer{margin-top:16px;color:var(--muted);font-size:12px}@media(max-width:800px){.grid{grid-template-columns:1fr}.kpis{grid-template-columns:1fr 1fr}}
</style></head><body><main>
<h1>Prospect Intelligence · Panel</h1><div class="muted">Instantánea generada el ${esc(fmt(now))}</div>
<div class="kpis">${kpi("Empresas encontradas", s.totals.companies)}${kpi("Empresas analizadas", s.totals.analyzed)}${kpi("Oportunidades prioritarias", s.totals.priority)}${kpi("En pipeline activo", active)}</div>
<div class="grid">
${panel("Distribución de puntuaciones", bars(s.scoreDistribution.map((b) => ({ label: `${b.from}-${b.from + 9 + (b.from === 90 ? 1 : 0)}`, value: b.count })), "Sin empresas analizadas."))}
${panel("Estado del pipeline", bars(CRM_STAGES.map((st) => ({ label: CRM_STAGE_LABELS[st], value: s.pipeline.find((p) => p.stage === st)?.count ?? 0 })), ""))}
${panel("Problemas más habituales", bars(s.topProblems.map((p: any) => ({ label: PROBLEM_LABELS[p.type] ?? p.title ?? p.type, value: p.companies })), "Aún no se han detectado problemas."))}
${panel("Servicios con mayor oportunidad", bars(s.topServices.map((x: any) => ({ label: SERVICE_LABELS[x.service as Service] ?? x.service, value: x.companies })), "Sin datos todavía."))}
</div>
<section class="panel" style="margin-bottom:12px"><header>Mejores prospectos</header><table><thead><tr><th>Empresa</th><th>Ubicación</th><th class="r">Puntuación</th><th class="r">Oport.</th><th>Servicio principal</th><th>Estado</th></tr></thead><tbody>${top.map((c: any) => `<tr><td><b>${esc(c.name)}</b><div class="muted">${esc(c.website ?? "Sin web")}</div></td><td>${esc(c.city ?? "")}</td><td class="r">${c.score ?? "—"}</td><td class="r">${c.opportunityCount ?? 0}</td><td>${esc(SERVICE_LABELS[c.topService as Service] ?? c.topService ?? "—")}</td><td>${esc(CRM_STAGE_LABELS[c.stage as keyof typeof CRM_STAGE_LABELS] ?? c.stage)}</td></tr>`).join("") || `<tr><td colspan="6" class="muted">Sin empresas.</td></tr>`}</tbody></table></section>
<section class="panel"><header>Actividad reciente</header><table><tbody>${s.recentActivity.map((a) => `<tr><td class="muted" style="width:170px">${esc(fmt(a.createdAt))}</td><td>${esc(a.description)}</td></tr>`).join("") || `<tr><td class="muted">Sin actividad.</td></tr>`}</tbody></table></section>
<footer>Puntuaciones heurísticas para priorizar, no una medida científica.</footer>
</main></body></html>`;
}
