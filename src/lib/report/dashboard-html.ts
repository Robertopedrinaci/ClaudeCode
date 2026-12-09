import { listActivity, listCompanies, getCompany, listMessages, listNotes, listReports } from "../db/repo";
import { PROBLEM_LABELS } from "../labels";
import { CRM_STAGES, CRM_STAGE_LABELS, SERVICE_LABELS } from "../types";
import { mapCompanyDetail } from "../serialize";
import { CLIENT_JS } from "./dashboard-client";

export const DASHBOARD_FILENAME = "CaludeCode Test_DashboardPanel.html";

const CSS = `:root{--bg:#f7f7f8;--surface:#fff;--line:#e4e4e7;--line-strong:#d4d4d8;--text:#18181b;--muted:#71717a;--faint:#a1a1aa;--accent:#1d4ed8;--accent-soft:#eff4ff;--accent-line:#c7d6fb;--danger:#b42318;--danger-soft:#fef3f2;--ok:#067647;--ok-soft:#ecfdf3}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--text);font:13px/1.5 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}a{color:inherit;text-decoration:none}a.link{color:var(--accent)}a.link:hover{text-decoration:underline}
h1{font-size:18px;font-weight:650;margin:0}h2{font-size:13px;font-weight:650;margin:0}.muted{color:var(--muted)}.faint{color:var(--faint)}.num{font-variant-numeric:tabular-nums}
.shell{display:grid;grid-template-columns:208px 1fr;min-height:100vh}.side{background:var(--surface);border-right:1px solid var(--line);padding:16px 10px;position:sticky;top:0;height:100vh;display:flex;flex-direction:column;gap:2px}
.brand{font-weight:700;letter-spacing:.04em;font-size:12px;padding:4px 10px 16px}.brand span{color:var(--accent)}nav{display:flex;flex-direction:column;gap:2px}nav a{display:block;padding:6px 10px;border-radius:6px;color:#3f3f46}nav a:hover{background:#f4f4f5}nav a.active{background:var(--accent-soft);color:var(--accent);font-weight:600}
.foot{margin-top:auto;padding:8px 10px;font-size:12px;color:var(--muted)}.main{padding:20px 28px 48px;max-width:1280px;width:100%}.pagehead{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:16px}.sub{color:var(--muted);margin-top:2px}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:8px}.panel>header{display:flex;justify-content:space-between;align-items:center;padding:10px 14px;border-bottom:1px solid var(--line)}.body{padding:14px}.tw{overflow-x:auto}.panel:has(>table.t){overflow-x:auto}
.grid{display:grid;gap:12px;margin-bottom:12px}.g2{grid-template-columns:1fr 1fr}.top{align-items:start}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);border:1px solid var(--line);background:var(--surface);border-radius:8px;margin-bottom:12px}.kpi{padding:12px 16px;border-right:1px solid var(--line)}.kpi:last-child{border:0}.kpi .v{font-size:24px;font-weight:650;letter-spacing:-.02em}.kpi .l{color:var(--muted);font-size:12px}
.click{cursor:pointer}.kpi.click:hover,.hbar.click:hover{background:#fafafa}
.btn{font:inherit;display:inline-flex;align-items:center;padding:6px 12px;border:1px solid var(--line-strong);background:var(--surface);border-radius:6px;cursor:pointer;color:var(--text);font-weight:500}.btn:hover{background:#f4f4f5}.btn.sm{padding:3px 8px;font-size:12px}
input,select{font:inherit;padding:6px 8px;border:1px solid var(--line-strong);border-radius:6px;background:#fff;color:var(--text);width:100%}input:focus,select:focus{outline:2px solid var(--accent-line);border-color:var(--accent)}
label.f,.f{display:block;font-size:12px;color:var(--muted);font-weight:500}label.f>:last-child{margin-top:4px;color:var(--text);font-weight:400}.f>.btn{margin-top:19px}
table.t{width:100%;border-collapse:collapse}.t th{text-align:left;font-size:11px;text-transform:uppercase;letter-spacing:.05em;color:var(--muted);font-weight:600;padding:7px 12px;border-bottom:1px solid var(--line);background:#fafafa;white-space:nowrap;user-select:none}.t th.sortable{cursor:pointer}.t th.sortable:hover{color:var(--text)}
.t td{padding:8px 12px;border-bottom:1px solid #f0f0f2;vertical-align:middle}.t tbody tr:hover{background:#fafafa}.t tr:last-child td{border-bottom:0}.r{text-align:right}.cell-title{font-weight:600}tr:hover .cell-title{color:var(--accent)}
.badge{display:inline-block;padding:1px 7px;border-radius:10px;font-size:11.5px;font-weight:550;background:#f4f4f5;color:#3f3f46;border:1px solid var(--line);white-space:nowrap}.badge.accent{background:var(--accent-soft);color:var(--accent);border-color:var(--accent-line)}.badge.ok{background:var(--ok-soft);color:var(--ok);border-color:#abefc6}
.score{display:inline-flex;align-items:center;gap:8px}.score .bar{width:44px;height:5px;background:#ececee;border-radius:3px;overflow:hidden}.score .bar i{display:block;height:100%;background:var(--accent)}.score b{min-width:24px}
.filters{display:grid;grid-template-columns:repeat(6,1fr);gap:10px;padding:12px 14px;border-bottom:1px solid var(--line)}.empty{padding:28px 20px;text-align:center;color:var(--muted)}.empty b{display:block;color:var(--text);margin-bottom:4px}.error{padding:10px 14px;background:var(--danger-soft);color:var(--danger);border:1px solid #fecdca;border-radius:6px;margin-bottom:12px}
.hbar{display:grid;grid-template-columns:1fr 40px;gap:8px;align-items:center;padding:4px 6px;margin:0 -6px;border-radius:4px}.hbar b{text-align:right}.tr{height:8px;background:#f0f0f2;border-radius:2px;margin-top:3px}.tr i{display:block;height:100%;background:var(--accent);border-radius:2px}
.dl{display:grid;grid-template-columns:120px 1fr;gap:6px 12px;margin:0}.dl dt{color:var(--muted)}.dl dd{margin:0;word-break:break-word}.opp{padding:14px;border-bottom:1px solid var(--line)}.opp:last-child{border:0}.opp h3{margin:0 0 6px;font-size:13px;display:flex;gap:8px;align-items:center;flex-wrap:wrap}.opp .row{display:grid;grid-template-columns:110px 1fr;gap:4px 12px;margin-top:4px}.opp .row span:first-child{color:var(--muted)}
.detail{display:grid;grid-template-columns:minmax(0,1fr) 320px;gap:12px;align-items:start}.detail>.grid{margin:0}
.board{display:grid;grid-template-columns:repeat(9,minmax(190px,1fr));gap:10px;overflow-x:auto;align-items:start;padding-bottom:8px}.col{background:#f1f1f3;border-radius:8px;padding:8px;display:grid;gap:8px}.colh{font-weight:650;padding:2px 4px}.card{background:var(--surface);border:1px solid var(--line);border-radius:6px;padding:8px 10px}.card:hover{border-color:var(--accent-line)}
.banner{padding:8px 14px;background:#fffaeb;color:#b54708;border:1px solid #fedf89;border-radius:6px;margin-bottom:12px}
@media(max-width:1100px){.detail{grid-template-columns:minmax(0,1fr)}}
@media(max-width:960px){.shell{grid-template-columns:minmax(0,1fr)}.side{position:static;height:auto;flex-direction:row;flex-wrap:wrap;align-items:center;gap:4px 14px;padding:8px 14px;border-right:0;border-bottom:1px solid var(--line)}.brand{padding:4px 0;width:100%}nav{flex-direction:row}.foot{display:none}.main{padding:16px 14px 40px}.g2{grid-template-columns:1fr}.kpis,.filters{grid-template-columns:1fr 1fr}.kpi:nth-child(2){border-right:0}.kpi:nth-child(-n+2){border-bottom:1px solid var(--line)}}
@media(max-width:520px){.dl{grid-template-columns:100px 1fr}.opp .row{grid-template-columns:1fr}.pagehead{flex-wrap:wrap}}`;

const jsonForScript = (v: unknown) => JSON.stringify(v).replace(/</g, "\\u003c");

/** Panel HTML autocontenido e interactivo: datos reales de la base en el momento de exportar, sin servidor ni dependencias. */
export function buildDashboardHtml(): string {
  const base: { id: string }[] = [];
  for (let page = 1; ; page++) {
    const r = listCompanies({ sort: "score", order: "desc", page, pageSize: 200 });
    base.push(...r.items);
    if (base.length >= r.total || r.items.length === 0) break;
  }
  const companies = base.map((b) => {
    const row = getCompany(b.id)!;
    return { ...mapCompanyDetail(row), notes: listNotes(b.id), messages: listMessages(b.id), reportCount: listReports(b.id).length };
  });
  const data = {
    generatedAt: new Date().toISOString(),
    companies,
    activity: listActivity(60),
    labels: { problems: PROBLEM_LABELS, services: SERVICE_LABELS, stages: CRM_STAGE_LABELS, stageOrder: CRM_STAGES },
  };
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Prospect Intelligence · Panel</title><style>${CSS}</style></head><body>
<div class="shell"><aside class="side"><div class="brand">PROSPECT<span>·</span>INTELLIGENCE</div><nav><a href="#/panel" data-v="panel">Panel</a><a href="#/empresas" data-v="empresas">Empresas</a><a href="#/pipeline" data-v="pipeline">Pipeline</a></nav><div class="foot">Instantánea de solo lectura. Puntuaciones heurísticas, no una medida científica.</div></aside>
<main class="main"><div id="app"></div></main></div>
<script type="application/json" id="data">${jsonForScript(data)}</script>
<script>${CLIENT_JS}</script></body></html>`;
}
