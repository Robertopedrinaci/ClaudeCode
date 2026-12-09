import { ok, wrap } from "@/lib/api";
import { dashboardStats } from "@/lib/db/repo";
import { PROBLEM_LABELS } from "@/lib/labels";

export const dynamic = "force-dynamic";
export const GET = wrap(async () => {
  const s = dashboardStats();
  return ok({
    companies: s.totals.companies, analyzed: s.totals.analyzed, priority: s.totals.priority, searches: s.totals.searches,
    scoreDistribution: s.scoreDistribution.map((b) => ({ bucket: `${b.from}-${b.from + 9 + (b.from === 90 ? 1 : 0)}`, from: b.from, count: b.count })),
    topProblems: s.topProblems.map((p: any) => ({ type: p.type, label: PROBLEM_LABELS[p.type] ?? p.title, count: p.companies })),
    topServices: s.topServices.map((x: any) => ({ service: x.service, count: x.companies, avgSeverity: x.avgSeverity })),
    pipeline: s.pipeline, topProspects: s.topProspects, followUpsDue: s.followUpsDue,
    recent: s.recentActivity.map((a) => ({ at: a.createdAt, text: a.description, companyId: a.companyId, type: a.type })),
  });
});
