/** Script del panel HTML exportado. No usar backticks ni "${" aquí: se incrusta como cadena en la plantilla. */
export const CLIENT_JS = String.raw`
(function () {
  var D = JSON.parse(document.getElementById("data").textContent);
  var C = D.companies, L = D.labels;
  var $ = function (s, r) { return (r || document).querySelector(s); };
  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function fmt(s) { return s ? new Date(s).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "—"; }
  function host(u) { try { return new URL(u).host.replace(/^www\./, ""); } catch (e) { return u || ""; } }
  var svc = function (s) { return L.services[s] || s || "—"; };
  var stg = function (s) { return L.stages[s] || s || "—"; };
  var prob = function (o) { return L.problems[o.type] || o.title || o.type; };

  function bars(rows, empty) {
    if (!rows.length) return '<p class="muted">' + esc(empty) + "</p>";
    var max = Math.max.apply(null, [1].concat(rows.map(function (r) { return r.value; })));
    return rows.map(function (r) {
      var a = r.onclick ? ' class="hbar click" data-go="' + esc(r.onclick) + '"' : ' class="hbar"';
      return "<div" + a + "><div>" + esc(r.label) + '<div class="tr"><i style="width:' + (r.value / max * 100) + '%"></i></div></div><b>' + r.value + "</b></div>";
    }).join("");
  }
  function score(v) { return v == null ? '<span class="faint">Sin analizar</span>' : '<span class="score"><b>' + Math.round(v) + '</b><span class="bar"><i style="width:' + Math.min(100, v) + '%"></i></span></span>'; }
  function badge(s) { return '<span class="badge ' + (s === "prioritaria" ? "accent" : s === "ganada" ? "ok" : "") + '">' + esc(stg(s)) + "</span>"; }
  function count(arr, key) { var m = {}; arr.forEach(function (x) { var k = key(x); if (k != null) m[k] = (m[k] || 0) + 1; }); return m; }
  function sortedRows(m, labelFn, go) { return Object.keys(m).map(function (k) { return { key: k, label: labelFn(k), value: m[k], onclick: go ? go(k) : null }; }).sort(function (a, b) { return b.value - a.value; }); }

  /* ---------- estado y navegación ---------- */
  var F = { q: "", niche: "", location: "", minScore: "", minOpp: "", problem: "", service: "", stage: "", minRating: "", minReviews: "" };
  var sort = { k: "score", d: -1 };
  function route() { var h = location.hash.replace(/^#\/?/, ""); var p = h.split("/"); return { view: p[0] || "panel", id: p[1] }; }
  function go(h) { location.hash = h; }
  function nav(v) {
    document.querySelectorAll("nav a").forEach(function (a) { a.classList.toggle("active", a.getAttribute("data-v") === v); });
  }

  /* ---------- Panel ---------- */
  function panel() {
    var analyzed = C.filter(function (c) { return c.scoreResult; });
    var prio = C.filter(function (c) { return c.score != null && c.score >= 60; }).length;
    var active = C.filter(function (c) { return ["prioritaria", "contactada", "respondio", "reunion", "propuesta"].indexOf(c.stage) >= 0; }).length;
    var dist = {}; analyzed.forEach(function (c) { var b = Math.min(90, Math.floor(c.score / 10) * 10); dist[b] = (dist[b] || 0) + 1; });
    var distRows = Object.keys(dist).sort().map(function (b) { return { label: b + "-" + (+b + 9 + (+b === 90 ? 1 : 0)), value: dist[b], onclick: "empresas?minScore=" + b }; });
    var pm = count(C, function (c) { return c.stage; });
    var pipeRows = L.stageOrder.map(function (s) { return { label: stg(s), value: pm[s] || 0, onclick: "empresas?stage=" + s }; });
    var probC = {}; C.forEach(function (c) { var seen = {}; (c.opportunities || []).forEach(function (o) { if (!seen[o.type]) { seen[o.type] = 1; probC[o.type] = probC[o.type] || { l: prob(o), n: 0 }; probC[o.type].n++; } }); });
    var probRows = Object.keys(probC).map(function (k) { return { label: probC[k].l, value: probC[k].n, onclick: "empresas?problem=" + k }; }).sort(function (a, b) { return b.value - a.value; }).slice(0, 10);
    var svcC = {}; C.forEach(function (c) { var seen = {}; (c.opportunities || []).forEach(function (o) { if (!seen[o.service]) { seen[o.service] = 1; svcC[o.service] = (svcC[o.service] || 0) + 1; } }); });
    var svcRows = sortedRows(svcC, svc, function (k) { return "empresas?service=" + k; });
    var top = C.slice().sort(function (a, b) { return (b.score || -1) - (a.score || -1); }).slice(0, 8);
    var due = C.filter(function (c) { return c.followUpDate && c.stage !== "ganada" && c.stage !== "perdida"; }).sort(function (a, b) { return a.followUpDate < b.followUpDate ? -1 : 1; });
    var kp = function (l, v, g) { return '<div class="kpi click" data-go="' + g + '"><div class="v">' + v + '</div><div class="l">' + l + "</div></div>"; };
    return '<div class="pagehead"><div><h1>Panel</h1><div class="sub">Estado del mercado analizado y del pipeline · instantánea del ' + esc(fmt(D.generatedAt)) + "</div></div></div>" +
      '<div class="kpis">' + kp("Empresas encontradas", C.length, "empresas") + kp("Empresas analizadas", analyzed.length, "empresas") + kp("Oportunidades prioritarias (≥60)", prio, "empresas?minScore=60") + kp("En pipeline activo", active, "pipeline") + "</div>" +
      '<div class="grid g2 top">' +
      '<section class="panel"><header><h2>Distribución de puntuaciones</h2></header><div class="body">' + bars(distRows, "Sin empresas analizadas.") + "</div></section>" +
      '<section class="panel"><header><h2>Estado del pipeline</h2></header><div class="body">' + bars(pipeRows, "") + "</div></section>" +
      '<section class="panel"><header><h2>Problemas más habituales</h2></header><div class="body">' + bars(probRows, "Aún no se han detectado problemas.") + "</div></section>" +
      '<section class="panel"><header><h2>Servicios con mayor oportunidad</h2></header><div class="body">' + bars(svcRows, "Sin datos todavía.") + "</div></section></div>" +
      '<div class="grid g2 top"><section class="panel"><header><h2>Mejores prospectos</h2><a class="link" href="#/empresas">Ver todas</a></header>' +
      "<table class=\"t\"><tbody>" + top.map(function (c) { return '<tr class="click" data-go="empresa/' + c.id + '"><td><b>' + esc(c.name) + '</b><div class="muted">' + esc(c.city || "") + '</div></td><td>' + score(c.score) + "</td><td>" + esc(svc(c.topService)) + "</td></tr>"; }).join("") + "</tbody></table></section>" +
      '<section class="panel"><header><h2>Seguimientos programados</h2></header>' + (due.length ? "<table class=\"t\"><tbody>" + due.map(function (c) { return '<tr class="click" data-go="empresa/' + c.id + '"><td><b>' + esc(c.name) + '</b><div class="muted">' + esc(c.nextAction || "") + "</div></td><td>" + esc(c.followUpDate) + "</td><td>" + esc(c.owner || "") + "</td></tr>"; }).join("") + "</tbody></table>" : '<div class="empty">Sin seguimientos programados.</div>') + "</section></div>" +
      '<section class="panel"><header><h2>Actividad reciente</h2></header><table class="t"><tbody>' + D.activity.slice(0, 20).map(function (a) { return '<tr><td class="muted" style="width:170px">' + esc(fmt(a.createdAt)) + "</td><td>" + (a.companyId ? '<a class="link" href="#/empresa/' + a.companyId + '">' + esc(a.description) + "</a>" : esc(a.description)) + "</td></tr>"; }).join("") + "</tbody></table></section>";
  }

  /* ---------- Empresas ---------- */
  function matches(c) {
    var q = F.q.toLowerCase(), has = function (v, s) { return String(v || "").toLowerCase().indexOf(s.toLowerCase()) >= 0; };
    if (q && !(has(c.name, q) || has(c.address, q) || has(c.category, q))) return false;
    if (F.niche && !(has(c.niche, F.niche) || has(c.category, F.niche))) return false;
    if (F.location && !(has(c.city, F.location) || has(c.address, F.location))) return false;
    if (F.minScore !== "" && !(c.score != null && c.score >= +F.minScore)) return false;
    if (F.minOpp !== "" && !((c.opportunityCount || 0) >= +F.minOpp)) return false;
    if (F.problem && !(c.opportunities || []).some(function (o) { return o.type === F.problem; })) return false;
    if (F.service && !(c.opportunities || []).some(function (o) { return o.service === F.service; })) return false;
    if (F.stage && c.stage !== F.stage) return false;
    if (F.minRating !== "" && !(c.rating != null && c.rating >= +F.minRating)) return false;
    if (F.minReviews !== "" && !(c.reviewCount != null && c.reviewCount >= +F.minReviews)) return false;
    return true;
  }
  var COLS = [["name", "Empresa"], ["location", "Ubicación"], ["score", "Puntuación"], ["opp", "Oport."], ["service", "Servicio principal"], ["rating", "Valoración"], ["reviews", "Reseñas"], ["stage", "Estado"]];
  var SORTABLE = { name: 1, score: 1, opp: 1, rating: 1, reviews: 1, stage: 1 };
  function val(c, k) { return k === "name" ? c.name.toLowerCase() : k === "score" ? c.score : k === "opp" ? c.opportunityCount : k === "rating" ? c.rating : k === "reviews" ? c.reviewCount : k === "stage" ? L.stageOrder.indexOf(c.stage) : ""; }
  function opts(map, order, all) { return '<option value="">' + all + "</option>" + order.map(function (k) { return '<option value="' + k + '">' + esc(map[k]) + "</option>"; }).join(""); }
  function filterBar() {
    var probs = {}; C.forEach(function (c) { (c.opportunities || []).forEach(function (o) { probs[o.type] = prob(o); }); });
    var pk = Object.keys(probs).sort(function (a, b) { return probs[a] < probs[b] ? -1 : 1; });
    var inp = function (k, l, t) { return '<label class="f">' + l + '<input data-f="' + k + '" type="' + (t || "text") + '"' + (t === "number" ? ' min="0"' : "") + ' value="' + esc(F[k]) + '"></label>'; };
    var sel = function (k, l, o) { return '<label class="f">' + l + '<select data-f="' + k + '">' + o + "</select></label>"; };
    return '<div class="filters">' + inp("q", "Nombre") + inp("niche", "Nicho") + inp("location", "Ubicación") + sel("problem", "Problema detectado", opts(probs, pk, "Todos")) + sel("service", "Servicio recomendado", opts(L.services, Object.keys(L.services), "Todos")) + sel("stage", "Estado CRM", opts(L.stages, L.stageOrder, "Todos")) +
      inp("minScore", "Puntuación mín.", "number") + inp("minOpp", "Oportunidades mín.", "number") + inp("minRating", "Valoración mín.", "number") + inp("minReviews", "Reseñas mín.", "number") + '<div class="f"><button class="btn" id="clear">Limpiar filtros</button></div></div>';
  }
  function rows() {
    var list = C.filter(matches).sort(function (a, b) {
      var x = val(a, sort.k), y = val(b, sort.k); if (x == null) x = -1; if (y == null) y = -1;
      return (x < y ? -1 : x > y ? 1 : 0) * sort.d;
    });
    $("#count").textContent = list.length + " de " + C.length + " empresas";
    return list.length ? list.map(function (c) {
      return '<tr class="click" data-go="empresa/' + c.id + '"><td><b class="cell-title">' + esc(c.name) + '</b><div class="muted">' + esc(host(c.website) || "Sin web") + "</div></td><td>" + esc(c.city || "") + '<div class="muted">' + esc(c.niche || "") + "</div></td><td>" + score(c.score) + '</td><td class="num">' + (c.opportunityCount || 0) + "</td><td>" + esc(svc(c.topService)) + "</td><td>" + (c.rating != null ? c.rating : "—") + "</td><td>" + (c.reviewCount != null ? c.reviewCount : "—") + "</td><td>" + badge(c.stage) + "</td></tr>";
    }).join("") : '<tr><td colspan="8"><div class="empty"><b>Sin resultados</b>Prueba a quitar algún filtro.</div></td></tr>';
  }
  function thead() { return "<tr>" + COLS.map(function (c) { var s = SORTABLE[c[0]]; return '<th class="' + (s ? "sortable" : "") + '" data-s="' + (s ? c[0] : "") + '">' + c[1] + (sort.k === c[0] ? (sort.d < 0 ? " ↓" : " ↑") : "") + "</th>"; }).join("") + "</tr>"; }
  function empresas() {
    return '<div class="pagehead"><div><h1>Empresas</h1><div class="sub" id="count"></div></div></div><section class="panel">' + filterBar() + '<div class="tw"><table class="t"><thead id="thead">' + thead() + '</thead><tbody id="rows"></tbody></table></div></section>';
  }
  function bindEmpresas() {
    $("#rows").innerHTML = rows();
    document.querySelectorAll("[data-f]").forEach(function (el) { el.value = F[el.getAttribute("data-f")]; el.addEventListener("input", function () { F[el.getAttribute("data-f")] = el.value; $("#rows").innerHTML = rows(); }); });
    $("#clear").addEventListener("click", function () { Object.keys(F).forEach(function (k) { F[k] = ""; }); if (location.hash.indexOf("?") >= 0) go("/empresas"); else render(); });
    $("#thead").addEventListener("click", function (e) { var th = e.target.closest("th"); var k = th && th.getAttribute("data-s"); if (!k) return; if (sort.k === k) sort.d = -sort.d; else { sort.k = k; sort.d = k === "name" ? 1 : -1; } $("#thead").innerHTML = thead(); $("#rows").innerHTML = rows(); });
  }

  /* ---------- Pipeline ---------- */
  function pipeline() {
    return '<div class="pagehead"><div><h1>Pipeline</h1><div class="sub">Empresas por estado del CRM</div></div></div><div class="board">' + L.stageOrder.map(function (s) {
      var l = C.filter(function (c) { return c.stage === s; }).sort(function (a, b) { return (b.score || -1) - (a.score || -1); });
      return '<div class="col"><div class="colh">' + esc(stg(s)) + " <span class=\"muted\">" + l.length + "</span></div>" + (l.map(function (c) { return '<div class="card click" data-go="empresa/' + c.id + '"><b>' + esc(c.name) + "</b><div class=\"muted\">" + esc(c.city || "") + "</div><div>" + score(c.score) + "</div>" + (c.nextAction ? '<div class="muted">' + esc(c.nextAction) + (c.followUpDate ? " · " + esc(c.followUpDate) : "") + "</div>" : "") + "</div>"; }).join("") || '<div class="faint">—</div>') + "</div>";
    }).join("") + "</div>";
  }

  /* ---------- Ficha ---------- */
  var ASSESS = { webQuality: "Calidad web", leadCapture: "Captación de leads", reputation: "Reputación", digitalPresence: "Presencia digital" };
  var CH = { email: "Email", linkedin: "LinkedIn", whatsapp: "WhatsApp" };
  function ficha(id) {
    var c = C.filter(function (x) { return x.id === id; })[0];
    if (!c) return '<div class="error">Empresa no encontrada en esta instantánea.</div><a class="link" href="#/empresas">Volver a empresas</a>';
    var s = c.scoreResult, soc = Object.keys(c.socials || {});
    var asess = c.assessment ? Object.keys(c.assessment).map(function (k) { var v = c.assessment[k]; return "<dt>" + esc(ASSESS[k] || k) + "</dt><dd>" + esc(typeof v === "string" ? v : v && v.rating ? v.rating + ". " + (v.notes || "") : JSON.stringify(v)) + "</dd>"; }).join("") : "";
    var hours = Array.isArray(c.openingHours) ? c.openingHours.map(esc).join("<br>") : c.openingHours ? esc(c.openingHours) : '<span class="muted">No disponible</span>';
    var na = '<span class="muted">No disponible</span>';
    return '<div class="muted" style="margin-bottom:6px"><a class="link" href="#/empresas">Empresas</a> / ' + esc(c.name) + "</div>" +
      '<div class="pagehead"><div><h1>' + esc(c.name) + '</h1><div class="sub">' + esc([c.niche, c.city].filter(Boolean).join(" · ")) + "</div></div><div>" + badge(c.stage) + "</div></div>" +
      '<div class="detail"><div class="grid">' +
      '<section class="panel"><header><h2>Resumen del análisis</h2></header><div class="body">' + (c.summary ? "<p style=\"margin:0\">" + esc(c.summary) + "</p>" : '<span class="muted">Sin analizar.</span>') + (asess ? '<dl class="dl" style="margin-top:10px">' + asess + "</dl>" : "") + (c.analysisEngine ? '<div class="muted" style="margin-top:8px">Analizado con ' + (c.analysisEngine === "llm" ? "IA (" + esc(c.analysisModel || "Claude") + ")" : "motor de reglas") + " · " + esc(fmt(c.analyzedAt)) + "</div>" : "") + "</div></section>" +
      '<section class="panel"><header><h2>Oportunidades detectadas (' + (c.opportunities || []).length + ")</h2></header>" + ((c.opportunities || []).map(function (o) {
        return '<div class="opp"><h3>' + esc(o.title) + '<span class="badge ' + (o.impact === "alto" ? "accent" : "") + '">Impacto ' + esc(o.impact) + '</span><span class="badge">Confianza ' + esc(o.confidence) + '</span></h3><div class="row"><span>Problema</span><span>' + esc(o.problem) + '</span></div><div class="row"><span>Evidencia</span><ul style="margin:0;padding-left:16px">' + (o.evidence || []).map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + '</ul></div><div class="row"><span>Consecuencia</span><span>' + esc(o.consequence) + '</span></div><div class="row"><span>Solución</span><span>' + esc(o.solution) + ' <span class="muted">(' + esc(svc(o.service)) + ")</span></span></div></div>";
      }).join("") || '<div class="empty">Sin oportunidades justificables con la información disponible.</div>') + "</section>" +
      '<section class="panel"><header><h2>Desglose de la puntuación</h2><span class="muted">Heurística, no una medida científica</span></header>' + (s ? '<div class="tw"><table class="t"><thead><tr><th>Factor</th><th class="r">Peso</th><th class="r">Valor</th><th class="r">Puntos</th><th>Por qué</th></tr></thead><tbody>' + s.components.map(function (k) { return "<tr><td>" + esc(k.label) + '</td><td class="r num">' + k.weight + '</td><td class="r num">' + Math.round(k.value) + '</td><td class="r num"><b>' + k.points.toFixed(1) + '</b></td><td class="muted">' + esc(k.explanation) + "</td></tr>"; }).join("") + '<tr><td><b>Total</b></td><td></td><td></td><td class="r num"><b>' + Math.round(s.total) + '</b></td><td class="muted">Confianza del análisis: ' + Math.round(s.confidence) + "/100. " + esc(s.disclaimer) + "</td></tr></tbody></table></div>" : '<div class="empty">Sin puntuación.</div>') + "</section>" +
      '<section class="panel"><header><h2>Mensajes de contacto</h2></header>' + ((c.messages || []).map(function (m) { return '<div class="opp"><h3>' + esc(CH[m.channel] || m.channel) + '<span class="muted" style="font-weight:400;font-size:12px">' + esc(fmt(m.createdAt)) + "</span></h3>" + (m.subject ? '<div style="font-weight:600;margin-bottom:4px">Asunto: ' + esc(m.subject) + "</div>" : "") + '<div style="white-space:pre-wrap">' + esc(m.body) + '</div><div style="margin-top:8px"><button class="btn sm" data-copy="' + esc(m.id) + '">Copiar</button></div></div>'; }).join("") || '<div class="empty">Aún no se han generado mensajes para esta empresa.</div>') + "</section>" +
      "</div><div class=\"grid\">" +
      '<section class="panel"><header><h2>Puntuación</h2></header><div class="body">' + (s ? '<div style="font-size:32px;font-weight:650">' + Math.round(s.total) + '<span class="muted" style="font-size:14px"> / 100</span></div><div class="muted">Prioridad ' + esc(String(s.label).toLowerCase()) + "</div>" : '<span class="muted">Sin analizar</span>') + "</div></section>" +
      '<section class="panel"><header><h2>Datos de contacto</h2></header><div class="body"><dl class="dl"><dt>Web</dt><dd>' + (c.website ? '<a class="link" target="_blank" rel="noreferrer" href="' + esc(c.website) + '">' + esc(host(c.website)) + "</a>" : '<span class="muted">No encontrada</span>') + "</dd><dt>Teléfono</dt><dd>" + (c.phone ? esc(c.phone) : na) + "</dd><dt>Email</dt><dd>" + (c.email ? esc(c.email) : na) + "</dd><dt>Dirección</dt><dd>" + (c.address ? esc(c.address) : na) + "</dd><dt>Valoración</dt><dd>" + (c.rating != null ? c.rating + " (" + (c.reviewCount || 0) + " reseñas)" : na) + "</dd><dt>Redes</dt><dd>" + (soc.length ? soc.map(function (k) { return '<div><a class="link" target="_blank" rel="noreferrer" href="' + esc(c.socials[k]) + '">' + esc(k) + "</a></div>"; }).join("") : '<span class="muted">Ninguna detectada</span>') + "</dd><dt>Horarios</dt><dd>" + hours + "</dd><dt>Fuente</dt><dd>" + (c.sourceUrl ? '<a class="link" target="_blank" rel="noreferrer" href="' + esc(c.sourceUrl) + '">' + esc(c.source) + "</a>" : esc(c.source || "—")) + "</dd></dl></div></section>" +
      '<section class="panel"><header><h2>CRM</h2></header><div class="body"><dl class="dl"><dt>Estado</dt><dd>' + badge(c.stage) + "</dd><dt>Responsable</dt><dd>" + (c.owner ? esc(c.owner) : na) + "</dd><dt>Próxima acción</dt><dd>" + (c.nextAction ? esc(c.nextAction) : na) + "</dd><dt>Seguimiento</dt><dd>" + (c.followUpDate ? esc(c.followUpDate) : na) + "</dd></dl>" + ((c.notes || []).map(function (n) { return '<div style="border-top:1px solid var(--line);margin-top:8px;padding-top:6px"><div style="white-space:pre-wrap">' + esc(n.body) + '</div><div class="muted" style="font-size:12px">' + esc(fmt(n.createdAt)) + (n.author ? " · " + esc(n.author) : "") + "</div></div>"; }).join("")) + "</div></section></div></div>";
  }

  /* ---------- render ---------- */
  function render() {
    var r = route(), el = $("#app"), v = r.view.split("?")[0];
    if (v === "empresas") { var qs = (location.hash.split("?")[1] || ""); if (qs) { qs.split("&").forEach(function (p) { var kv = p.split("="); if (["minScore", "stage", "problem", "service"].indexOf(kv[0]) >= 0) F[kv[0]] = decodeURIComponent(kv[1] || ""); }); } }
    nav(v === "empresa" ? "empresas" : v);
    if (v === "empresas") { el.innerHTML = empresas(); bindEmpresas(); }
    else if (v === "pipeline") el.innerHTML = pipeline();
    else if (v === "empresa") el.innerHTML = ficha(r.id);
    else el.innerHTML = panel();
    window.scrollTo(0, 0);
  }
  document.addEventListener("click", function (e) {
    var g = e.target.closest("[data-go]"); if (g && !e.target.closest("a,button")) { Object.keys(F).forEach(function (k) { F[k] = ""; }); go("/" + g.getAttribute("data-go")); return; }
    var b = e.target.closest("[data-copy]");
    if (b) { var id = b.getAttribute("data-copy"), m = null; C.forEach(function (c) { (c.messages || []).forEach(function (x) { if (x.id === id) m = x; }); }); if (m) { var t = (m.subject ? "Asunto: " + m.subject + "\n\n" : "") + m.body; (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(function () { b.textContent = "Copiado"; }, function () { b.textContent = "Selecciona el texto"; }); } }
  });
  window.addEventListener("hashchange", render);
  render();
})();
`;
