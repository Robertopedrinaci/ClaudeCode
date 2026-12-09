import { getDb } from "./db/client";
import type { CompanyRow, SearchRow } from "./db/repo";
import { latestAnalysis } from "./db/repo";

export const mapSearch = (s: SearchRow) => ({
  id: s.id, niche: s.niche, location: s.location, requestedCount: s.requestedCount, status: s.status, provider: s.provider,
  found: s.foundCount, analyzed: s.analyzedCount, notes: s.notes, error: s.error, createdAt: s.createdAt, finishedAt: s.finishedAt,
});

function topService(companyId: string): string | null {
  const r = getDb().prepare(
    `SELECT service FROM opportunities WHERE analysis_id=(SELECT id FROM analyses WHERE company_id=? ORDER BY created_at DESC LIMIT 1)
     GROUP BY service ORDER BY SUM(severity) DESC LIMIT 1`,
  ).get(companyId) as { service: string } | undefined;
  return r?.service ?? null;
}

export function mapCompanyListItem(c: CompanyRow) {
  return {
    id: c.id, name: c.name, niche: c.niche, category: c.category, city: c.city, address: c.address, phone: c.phone, email: c.email,
    website: c.website, rating: c.rating, reviewCount: c.reviewCount, score: c.score, scoreConfidence: c.scoreConfidence,
    opportunityCount: c.opportunityCount, topService: topService(c.id), stage: c.crmStage, owner: c.crmOwner,
    nextAction: c.crmNextAction, followUpDate: c.crmFollowUpDate, source: c.source, lastAnalyzedAt: c.lastAnalyzedAt, updatedAt: c.updatedAt,
  };
}

export function mapCompanyDetail(c: CompanyRow) {
  const a = latestAnalysis(c.id);
  return {
    ...mapCompanyListItem(c),
    lat: c.lat, lng: c.lng, openingHours: c.openingHours, socials: c.socials, businessStatus: c.businessStatus,
    sourceId: c.sourceId, sourceUrl: c.sourceUrl, provenance: c.provenance, missingFields: c.missingFields,
    sourceFetchedAt: c.sourceFetchedAt, firstSeenAt: c.firstSeenAt,
    summary: a?.summary ?? null, analysisEngine: a?.engine ?? null, analysisModel: a?.model ?? null, analyzedAt: a?.createdAt ?? null,
    assessment: a?.assessment ?? null, scoreResult: a?.score ?? null, opportunities: a?.opportunities ?? [],
  };
}
