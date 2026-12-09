import { getDb, json, newId, nowIso } from "./client";
import { CRM_STAGES, type CrmStage, type DiscoveredBusiness, type OpportunityDraft, type ScoreResult, type WebsiteSignals } from "../types";

/* ------------------------------ Tipos de fila ------------------------------ */

export interface CompanyRow {
  id: string; name: string; niche: string | null; category: string | null; address: string | null; city: string | null;
  lat: number | null; lng: number | null; phone: string | null; email: string | null; website: string | null;
  rating: number | null; reviewCount: number | null; openingHours: unknown; socials: Record<string, string>;
  businessStatus: string | null; source: string; sourceId: string; sourceUrl: string | null;
  provenance: Record<string, unknown>; missingFields: string[]; sourceFetchedAt: string;
  crmStage: CrmStage; crmOwner: string | null; crmNextAction: string | null; crmFollowUpDate: string | null;
  score: number | null; scoreConfidence: number | null; opportunityCount: number; lastAnalyzedAt: string | null;
  firstSeenAt: string; updatedAt: string;
}

function mapCompany(r: any): CompanyRow {
  return {
    id: r.id, name: r.name, niche: r.niche, category: r.category, address: r.address, city: r.city,
    lat: r.lat, lng: r.lng, phone: r.phone, email: r.email, website: r.website, rating: r.rating,
    reviewCount: r.review_count, openingHours: json(r.opening_hours, null), socials: json(r.socials, {}),
    businessStatus: r.business_status, source: r.source, sourceId: r.source_id, sourceUrl: r.source_url,
    provenance: json(r.provenance, {}), missingFields: json(r.missing_fields, []), sourceFetchedAt: r.source_fetched_at,
    crmStage: r.crm_stage, crmOwner: r.crm_owner, crmNextAction: r.crm_next_action, crmFollowUpDate: r.crm_follow_up_date,
    score: r.score, scoreConfidence: r.score_confidence, opportunityCount: r.opportunity_count,
    lastAnalyzedAt: r.last_analyzed_at, firstSeenAt: r.first_seen_at, updatedAt: r.updated_at,
  };
}

/* -------------------------------- Actividad -------------------------------- */

export function logActivity(a: { type: string; description: string; companyId?: string | null; searchId?: string | null; meta?: unknown }) {
  getDb().prepare(
    `INSERT INTO activities (id, company_id, search_id, type, description, meta, created_at) VALUES (?,?,?,?,?,?,?)`,
  ).run(newId(), a.companyId ?? null, a.searchId ?? null, a.type, a.description, JSON.stringify(a.meta ?? {}), nowIso());
}

export function listActivity(limit = 30, companyId?: string) {
  const rows = getDb().prepare(
    `SELECT a.*, c.name AS company_name FROM activities a LEFT JOIN companies c ON c.id = a.company_id
     ${companyId ? "WHERE a.company_id = ?" : ""} ORDER BY a.created_at DESC LIMIT ?`,
  ).all(...(companyId ? [companyId, limit] : [limit])) as any[];
  return rows.map((r) => ({
    id: r.id, type: r.type, description: r.description, companyId: r.company_id, companyName: r.company_name ?? null,
    searchId: r.search_id, meta: json(r.meta, {}), createdAt: r.created_at,
  }));
}

/* --------------------------------- Búsquedas -------------------------------- */

export interface SearchRow {
  id: string; niche: string; location: string; requestedCount: number; status: string; provider: string | null;
  foundCount: number; analyzedCount: number; notes: string[]; error: string | null; createdAt: string; finishedAt: string | null;
}
const mapSearch = (r: any): SearchRow => ({
  id: r.id, niche: r.niche, location: r.location, requestedCount: r.requested_count, status: r.status, provider: r.provider,
  foundCount: r.found_count, analyzedCount: r.analyzed_count, notes: json(r.notes, []), error: r.error,
  createdAt: r.created_at, finishedAt: r.finished_at,
});

export function createSearch(niche: string, location: string, requestedCount: number): SearchRow {
  const id = newId();
  getDb().prepare(`INSERT INTO searches (id, niche, location, requested_count, created_at) VALUES (?,?,?,?,?)`)
    .run(id, niche, location, requestedCount, nowIso());
  logActivity({ type: "search_started", description: `Búsqueda: ${niche} en ${location}`, searchId: id });
  return getSearch(id)!;
}
export const getSearch = (id: string) => {
  const r = getDb().prepare(`SELECT * FROM searches WHERE id = ?`).get(id);
  return r ? mapSearch(r) : null;
};
export const listSearches = (limit = 50) =>
  (getDb().prepare(`SELECT * FROM searches ORDER BY created_at DESC LIMIT ?`).all(limit) as any[]).map(mapSearch);

export function updateSearch(id: string, patch: Partial<{ status: string; provider: string; foundCount: number; analyzedCount: number; notes: string[]; error: string | null; finishedAt: string }>) {
  const map: Record<string, string> = { status: "status", provider: "provider", foundCount: "found_count", analyzedCount: "analyzed_count", notes: "notes", error: "error", finishedAt: "finished_at" };
  const sets: string[] = []; const vals: unknown[] = [];
  for (const [k, v] of Object.entries(patch)) {
    sets.push(`${map[k]} = ?`);
    vals.push(k === "notes" ? JSON.stringify(v) : v);
  }
  if (sets.length) getDb().prepare(`UPDATE searches SET ${sets.join(", ")} WHERE id = ?`).run(...vals, id);
}

export function searchCompanies(searchId: string): CompanyRow[] {
  return (getDb().prepare(
    `SELECT c.* FROM search_results sr JOIN companies c ON c.id = sr.company_id WHERE sr.search_id = ? ORDER BY sr.rank`,
  ).all(searchId) as any[]).map(mapCompany);
}

/* --------------------------------- Empresas --------------------------------- */

const digits = (s?: string | null) => (s || "").replace(/\D/g, "");
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

/** Inserta o actualiza una empresa descubierta. Devuelve su id. La información CRM nunca se sobrescribe. */
export function upsertDiscovered(b: DiscoveredBusiness, niche: string, searchId: string, rank: number): { id: string; created: boolean } {
  const db = getDb();
  const key = `${b.source}:${b.sourceId}`;
  const now = nowIso();
  let row = db.prepare(`SELECT id FROM companies WHERE dedupe_key = ?`).get(key) as { id: string } | undefined;
  if (!row && b.phone) {
    // Misma empresa encontrada por otra fuente: mismo nombre normalizado y mismo teléfono.
    const cands = db.prepare(`SELECT id, name, phone FROM companies WHERE phone IS NOT NULL`).all() as any[];
    const hit = cands.find((c) => digits(c.phone) === digits(b.phone) && digits(b.phone).length >= 7 && norm(c.name) === norm(b.name));
    if (hit) row = { id: hit.id };
  }
  const provenance: Record<string, unknown> = {};
  for (const f of ["name", "address", "phone", "website", "rating", "reviewCount", "openingHours"]) provenance[f] = { source: b.source, fetchedAt: now };
  const values = {
    name: b.name, category: b.category ?? null, address: b.address ?? null, city: b.city ?? null,
    lat: b.lat ?? null, lng: b.lng ?? null, phone: b.phone ?? null, email: b.email ?? null, website: b.website ?? null,
    rating: b.rating ?? null, review_count: b.reviewCount ?? null,
    opening_hours: b.openingHours ? JSON.stringify(b.openingHours) : null,
    socials: JSON.stringify(b.socials ?? {}), business_status: b.businessStatus ?? null,
    source_url: b.sourceUrl ?? null, provenance: JSON.stringify(provenance),
    missing_fields: JSON.stringify(b.missingFields ?? []),
  };
  let id: string; let created = false;
  if (row) {
    id = row.id;
    // Los datos del proveedor refrescan; los campos vacíos no pisan lo ya conocido.
    db.prepare(
      `UPDATE companies SET name=@name, category=COALESCE(@category,category), address=COALESCE(@address,address), city=COALESCE(@city,city),
       lat=COALESCE(@lat,lat), lng=COALESCE(@lng,lng), phone=COALESCE(@phone,phone), email=COALESCE(@email,email),
       website=COALESCE(@website,website), rating=COALESCE(@rating,rating), review_count=COALESCE(@review_count,review_count),
       opening_hours=COALESCE(@opening_hours,opening_hours), business_status=COALESCE(@business_status,business_status),
       source_url=COALESCE(@source_url,source_url), provenance=@provenance, missing_fields=@missing_fields,
       source_fetched_at=@now, updated_at=@now WHERE id=@id`,
    ).run({ ...values, now, id });
  } else {
    id = newId(); created = true;
    db.prepare(
      `INSERT INTO companies (id, dedupe_key, name, niche, category, address, city, lat, lng, phone, email, website, rating, review_count,
        opening_hours, socials, business_status, source, source_id, source_url, provenance, missing_fields, source_fetched_at, first_seen_at, updated_at)
       VALUES (@id,@key,@name,@niche,@category,@address,@city,@lat,@lng,@phone,@email,@website,@rating,@review_count,
        @opening_hours,@socials,@business_status,@source,@source_id,@source_url,@provenance,@missing_fields,@now,@now,@now)`,
    ).run({ ...values, id, key, niche, source: b.source, source_id: b.sourceId, now });
    logActivity({ type: "company_found", description: `Empresa encontrada: ${b.name}`, companyId: id, searchId });
  }
  db.prepare(`INSERT OR REPLACE INTO search_results (search_id, company_id, rank) VALUES (?,?,?)`).run(searchId, id, rank);
  return { id, created };
}

export function getCompany(id: string): CompanyRow | null {
  const r = getDb().prepare(`SELECT * FROM companies WHERE id = ?`).get(id);
  return r ? mapCompany(r) : null;
}

export function deleteCompany(id: string) {
  getDb().prepare(`DELETE FROM companies WHERE id = ?`).run(id);
}

export function updateCompanySocials(id: string, socials: Record<string, string>, email?: string | null) {
  getDb().prepare(`UPDATE companies SET socials=?, email=COALESCE(email, ?), updated_at=? WHERE id=?`)
    .run(JSON.stringify(socials), email ?? null, nowIso(), id);
}

export interface CompanyFilters {
  q?: string; niche?: string; location?: string; minScore?: number; maxScore?: number; minOpportunities?: number;
  maxOpportunities?: number; problem?: string; service?: string; stage?: string; minRating?: number; maxRating?: number;
  minReviews?: number; maxReviews?: number; owner?: string; hasWebsite?: boolean; searchId?: string;
  sort?: "score" | "name" | "rating" | "reviews" | "opportunities" | "updated" | "followUp"; order?: "asc" | "desc";
  page?: number; pageSize?: number;
}

export function listCompanies(f: CompanyFilters) {
  const where: string[] = []; const p: unknown[] = [];
  const like = (s: string) => `%${s.replace(/[%_]/g, "")}%`;
  if (f.q) { where.push(`(c.name LIKE ? OR c.address LIKE ? OR c.category LIKE ?)`); p.push(like(f.q), like(f.q), like(f.q)); }
  if (f.niche) { where.push(`(c.niche LIKE ? OR c.category LIKE ?)`); p.push(like(f.niche), like(f.niche)); }
  if (f.location) { where.push(`(c.city LIKE ? OR c.address LIKE ?)`); p.push(like(f.location), like(f.location)); }
  if (f.minScore != null) { where.push(`c.score >= ?`); p.push(f.minScore); }
  if (f.maxScore != null) { where.push(`c.score <= ?`); p.push(f.maxScore); }
  if (f.minOpportunities != null) { where.push(`c.opportunity_count >= ?`); p.push(f.minOpportunities); }
  if (f.maxOpportunities != null) { where.push(`c.opportunity_count <= ?`); p.push(f.maxOpportunities); }
  if (f.problem) { where.push(`EXISTS (SELECT 1 FROM opportunities o JOIN analyses a ON a.id=o.analysis_id WHERE o.company_id=c.id AND o.type=? AND a.id=(SELECT id FROM analyses WHERE company_id=c.id ORDER BY created_at DESC LIMIT 1))`); p.push(f.problem); }
  if (f.service) { where.push(`EXISTS (SELECT 1 FROM opportunities o WHERE o.company_id=c.id AND o.service=? AND o.analysis_id=(SELECT id FROM analyses WHERE company_id=c.id ORDER BY created_at DESC LIMIT 1))`); p.push(f.service); }
  if (f.stage) { where.push(`c.crm_stage = ?`); p.push(f.stage); }
  if (f.owner) { where.push(`c.crm_owner = ?`); p.push(f.owner); }
  if (f.minRating != null) { where.push(`c.rating >= ?`); p.push(f.minRating); }
  if (f.maxRating != null) { where.push(`c.rating <= ?`); p.push(f.maxRating); }
  if (f.minReviews != null) { where.push(`c.review_count >= ?`); p.push(f.minReviews); }
  if (f.maxReviews != null) { where.push(`c.review_count <= ?`); p.push(f.maxReviews); }
  if (f.hasWebsite != null) where.push(f.hasWebsite ? `c.website IS NOT NULL` : `c.website IS NULL`);
  if (f.searchId) { where.push(`c.id IN (SELECT company_id FROM search_results WHERE search_id = ?)`); p.push(f.searchId); }
  const sortCol = { score: "c.score", name: "c.name COLLATE NOCASE", rating: "c.rating", reviews: "c.review_count", opportunities: "c.opportunity_count", updated: "c.updated_at", followUp: "c.crm_follow_up_date" }[f.sort ?? "score"];
  const order = f.order === "asc" ? "ASC" : "DESC";
  const pageSize = Math.min(Math.max(f.pageSize ?? 25, 1), 200);
  const page = Math.max(f.page ?? 1, 1);
  const w = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const db = getDb();
  const total = (db.prepare(`SELECT COUNT(*) n FROM companies c ${w}`).get(...p) as { n: number }).n;
  const rows = db.prepare(`SELECT c.* FROM companies c ${w} ORDER BY ${sortCol} ${order} NULLS LAST, c.name LIMIT ? OFFSET ?`)
    .all(...p, pageSize, (page - 1) * pageSize) as any[];
  return { items: rows.map(mapCompany), total, page, pageSize };
}

/* ----------------------------------- CRM ----------------------------------- */

export function updateCrm(id: string, patch: { stage?: string; owner?: string | null; nextAction?: string | null; followUpDate?: string | null }) {
  const db = getDb();
  const cur = getCompany(id);
  if (!cur) return null;
  if (patch.stage !== undefined && !(CRM_STAGES as readonly string[]).includes(patch.stage)) throw new Error(`Estado CRM inválido: ${patch.stage}`);
  if (patch.followUpDate && !/^\d{4}-\d{2}-\d{2}$/.test(patch.followUpDate)) throw new Error("followUpDate debe tener formato YYYY-MM-DD");
  const next = {
    stage: patch.stage ?? cur.crmStage,
    owner: patch.owner !== undefined ? patch.owner : cur.crmOwner,
    nextAction: patch.nextAction !== undefined ? patch.nextAction : cur.crmNextAction,
    followUpDate: patch.followUpDate !== undefined ? patch.followUpDate : cur.crmFollowUpDate,
  };
  db.prepare(`UPDATE companies SET crm_stage=?, crm_owner=?, crm_next_action=?, crm_follow_up_date=?, updated_at=? WHERE id=?`)
    .run(next.stage, next.owner, next.nextAction, next.followUpDate, nowIso(), id);
  if (next.stage !== cur.crmStage) logActivity({ type: "stage_changed", companyId: id, description: `${cur.name}: ${cur.crmStage} → ${next.stage}`, meta: { from: cur.crmStage, to: next.stage } });
  else logActivity({ type: "crm_updated", companyId: id, description: `${cur.name}: CRM actualizado` });
  return getCompany(id);
}

export function addNote(companyId: string, body: string, author?: string | null) {
  const id = newId();
  getDb().prepare(`INSERT INTO notes (id, company_id, body, author, created_at) VALUES (?,?,?,?,?)`).run(id, companyId, body, author ?? null, nowIso());
  const c = getCompany(companyId);
  logActivity({ type: "note_added", companyId, description: `Nota añadida en ${c?.name ?? "empresa"}` });
  return id;
}
export const listNotes = (companyId: string) =>
  (getDb().prepare(`SELECT * FROM notes WHERE company_id=? ORDER BY created_at DESC`).all(companyId) as any[])
    .map((r) => ({ id: r.id, body: r.body, author: r.author, createdAt: r.created_at }));

/* ------------------------- Snapshots, análisis, oportunidades ------------------------- */

export function saveSnapshot(companyId: string, signals: WebsiteSignals, textExcerpt: string): string {
  const id = newId();
  getDb().prepare(`INSERT INTO website_snapshots (id, company_id, url, reachable, signals, text_excerpt, fetched_at) VALUES (?,?,?,?,?,?,?)`)
    .run(id, companyId, signals.url, signals.reachable ? 1 : 0, JSON.stringify(signals), textExcerpt, signals.fetchedAt);
  return id;
}
export function latestSnapshot(companyId: string) {
  const r = getDb().prepare(`SELECT * FROM website_snapshots WHERE company_id=? ORDER BY fetched_at DESC LIMIT 1`).get(companyId) as any;
  return r ? { id: r.id as string, signals: json<WebsiteSignals | null>(r.signals, null), textExcerpt: r.text_excerpt as string, fetchedAt: r.fetched_at as string } : null;
}

export function saveAnalysis(a: {
  companyId: string; snapshotId: string | null; engine: "llm" | "rules"; model?: string | null; summary: string;
  assessment: unknown; score: ScoreResult; opportunities: OpportunityDraft[];
}): string {
  const db = getDb(); const id = newId(); const now = nowIso();
  db.transaction(() => {
    db.prepare(`INSERT INTO analyses (id, company_id, snapshot_id, engine, model, summary, assessment, score, score_confidence, score_breakdown, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)`)
      .run(id, a.companyId, a.snapshotId, a.engine, a.model ?? null, a.summary, JSON.stringify(a.assessment), a.score.total, a.score.confidence, JSON.stringify(a.score), now);
    const ins = db.prepare(`INSERT INTO opportunities (id, analysis_id, company_id, type, title, problem, evidence, consequence, solution, service, impact, severity, confidence, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`);
    for (const o of a.opportunities) ins.run(newId(), id, a.companyId, o.type, o.title, o.problem, JSON.stringify(o.evidence), o.consequence, o.solution, o.service, o.impact, o.severity, o.confidence, now);
    db.prepare(`UPDATE companies SET score=?, score_confidence=?, opportunity_count=?, last_analyzed_at=?, updated_at=?,
       crm_stage = CASE WHEN crm_stage='nueva' THEN 'analizada' ELSE crm_stage END WHERE id=?`)
      .run(a.score.total, a.score.confidence, a.opportunities.length, now, now, a.companyId);
  })();
  const c = getCompany(a.companyId);
  logActivity({ type: "analysis_completed", companyId: a.companyId, description: `Análisis completado: ${c?.name} (${a.score.total}/100, ${a.opportunities.length} oportunidades)`, meta: { engine: a.engine } });
  return id;
}

export function latestAnalysis(companyId: string) {
  const db = getDb();
  const r = db.prepare(`SELECT * FROM analyses WHERE company_id=? ORDER BY created_at DESC LIMIT 1`).get(companyId) as any;
  if (!r) return null;
  const opps = (db.prepare(`SELECT * FROM opportunities WHERE analysis_id=? ORDER BY severity DESC, created_at`).all(r.id) as any[]).map((o) => ({
    id: o.id as string, type: o.type as string, title: o.title as string, problem: o.problem as string, evidence: json<string[]>(o.evidence, []),
    consequence: o.consequence as string, solution: o.solution as string, service: o.service as string, impact: o.impact as string,
    severity: o.severity as number, confidence: o.confidence as string,
  }));
  return {
    id: r.id as string, engine: r.engine as string, model: r.model as string | null, summary: r.summary as string,
    assessment: json<Record<string, unknown>>(r.assessment, {}), score: json<ScoreResult | null>(r.score_breakdown, null),
    createdAt: r.created_at as string, snapshotId: r.snapshot_id as string | null, opportunities: opps,
  };
}

/* ------------------------------ Mensajes e informes ------------------------------ */

export function saveMessage(m: { companyId: string; channel: string; subject?: string | null; body: string; opportunityIds?: string[]; engine?: string | null }) {
  const id = newId();
  getDb().prepare(`INSERT INTO messages (id, company_id, channel, subject, body, opportunity_ids, engine, created_at) VALUES (?,?,?,?,?,?,?,?)`)
    .run(id, m.companyId, m.channel, m.subject ?? null, m.body, JSON.stringify(m.opportunityIds ?? []), m.engine ?? null, nowIso());
  logActivity({ type: "message_created", companyId: m.companyId, description: `Mensaje (${m.channel}) generado`, meta: { messageId: id } });
  return id;
}
export const listMessages = (companyId: string) =>
  (getDb().prepare(`SELECT * FROM messages WHERE company_id=? ORDER BY created_at DESC`).all(companyId) as any[]).map((r) => ({
    id: r.id, channel: r.channel, subject: r.subject, body: r.body, opportunityIds: json<string[]>(r.opportunity_ids, []), engine: r.engine, createdAt: r.created_at,
  }));

export function saveReport(r: { companyId: string; analysisId?: string | null; title: string; content: unknown; filePath?: string | null }) {
  const id = newId();
  getDb().prepare(`INSERT INTO reports (id, company_id, analysis_id, title, content, file_path, created_at) VALUES (?,?,?,?,?,?,?)`)
    .run(id, r.companyId, r.analysisId ?? null, r.title, JSON.stringify(r.content), r.filePath ?? null, nowIso());
  logActivity({ type: "report_created", companyId: r.companyId, description: `Informe creado: ${r.title}`, meta: { reportId: id } });
  return id;
}
export const listReports = (companyId: string) =>
  (getDb().prepare(`SELECT * FROM reports WHERE company_id=? ORDER BY created_at DESC`).all(companyId) as any[]).map((r) => ({
    id: r.id, title: r.title, analysisId: r.analysis_id, content: json(r.content, {}), filePath: r.file_path, createdAt: r.created_at,
  }));

/* -------------------------------- Dashboard -------------------------------- */

export function dashboardStats() {
  const db = getDb();
  const one = (sql: string, ...p: unknown[]) => (db.prepare(sql).get(...p) as any);
  const all = (sql: string, ...p: unknown[]) => db.prepare(sql).all(...p) as any[];
  const latest = `o.analysis_id = (SELECT id FROM analyses WHERE company_id=o.company_id ORDER BY created_at DESC LIMIT 1)`;
  return {
    totals: {
      companies: one(`SELECT COUNT(*) n FROM companies`).n,
      analyzed: one(`SELECT COUNT(*) n FROM companies WHERE last_analyzed_at IS NOT NULL`).n,
      priority: one(`SELECT COUNT(*) n FROM companies WHERE score >= 60`).n,
      searches: one(`SELECT COUNT(*) n FROM searches`).n,
    },
    scoreDistribution: all(`SELECT (score/10)*10 AS bucket, COUNT(*) n FROM companies WHERE score IS NOT NULL GROUP BY bucket ORDER BY bucket`)
      .map((r) => ({ from: Math.min(r.bucket, 90), count: r.n })),
    topProblems: all(`SELECT o.type, MIN(o.title) title, COUNT(DISTINCT o.company_id) companies FROM opportunities o WHERE ${latest} GROUP BY o.type ORDER BY companies DESC LIMIT 10`),
    topServices: all(`SELECT o.service, COUNT(DISTINCT o.company_id) companies, ROUND(AVG(o.severity),1) avgSeverity FROM opportunities o WHERE ${latest} GROUP BY o.service ORDER BY companies DESC`),
    pipeline: CRM_STAGES.map((s) => ({ stage: s, count: one(`SELECT COUNT(*) n FROM companies WHERE crm_stage=?`, s).n })),
    topProspects: all(`SELECT id, name, city, score, opportunity_count FROM companies WHERE score IS NOT NULL AND crm_stage NOT IN ('ganada','perdida') ORDER BY score DESC LIMIT 8`)
      .map((r) => ({ id: r.id, name: r.name, city: r.city, score: r.score, opportunityCount: r.opportunity_count })),
    followUpsDue: all(`SELECT id, name, crm_next_action, crm_follow_up_date FROM companies WHERE crm_follow_up_date IS NOT NULL AND crm_follow_up_date <= date('now','+7 day') AND crm_stage NOT IN ('ganada','perdida') ORDER BY crm_follow_up_date LIMIT 10`)
      .map((r) => ({ id: r.id, name: r.name, nextAction: r.crm_next_action, followUpDate: r.crm_follow_up_date })),
    recentActivity: listActivity(15),
  };
}

/* ---- Mensajes/informes: edición y lectura puntual (hilo mensajes+informe+CRM) ---- */

export function updateMessage(id: string, patch: { subject?: string | null; body?: string }) {
  const db = getDb();
  const cur = db.prepare(`SELECT * FROM messages WHERE id=?`).get(id) as any;
  if (!cur) return false;
  db.prepare(`UPDATE messages SET subject=?, body=?, engine=? WHERE id=?`).run(
    patch.subject !== undefined ? patch.subject : cur.subject, patch.body ?? cur.body,
    patch.body !== undefined && patch.body !== cur.body && cur.engine && !String(cur.engine).endsWith("+editado") ? `${cur.engine}+editado` : cur.engine, id);
  return true;
}
export const deleteMessage = (id: string) => getDb().prepare(`DELETE FROM messages WHERE id=?`).run(id).changes > 0;

export function getReport(id: string) {
  const r = getDb().prepare(`SELECT * FROM reports WHERE id=?`).get(id) as any;
  return r ? { id: r.id as string, companyId: r.company_id as string, analysisId: r.analysis_id as string | null, title: r.title as string, content: json<any>(r.content, {}), filePath: r.file_path as string | null, createdAt: r.created_at as string } : null;
}
export const deleteReport = (id: string) => getDb().prepare(`DELETE FROM reports WHERE id=?`).run(id).changes > 0;
