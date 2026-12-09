import { ok, wrap } from "@/lib/api";
import { listCompanies, type CompanyFilters } from "@/lib/db/repo";
import { mapCompanyListItem } from "@/lib/serialize";

export const dynamic = "force-dynamic";
const num = (v: string | null) => (v !== null && v !== "" && !Number.isNaN(Number(v)) ? Number(v) : undefined);
const str = (v: string | null) => (v ? v : undefined);

export const GET = wrap(async (req: Request) => {
  const sp = new URL(req.url).searchParams;
  const f: CompanyFilters = {
    q: str(sp.get("q")), niche: str(sp.get("niche")), location: str(sp.get("location")), minScore: num(sp.get("minScore")), maxScore: num(sp.get("maxScore")),
    minOpportunities: num(sp.get("minOpportunities")), maxOpportunities: num(sp.get("maxOpportunities")), problem: str(sp.get("problem")),
    service: str(sp.get("service")), stage: str(sp.get("stage")), owner: str(sp.get("owner")), minRating: num(sp.get("minRating")), maxRating: num(sp.get("maxRating")),
    minReviews: num(sp.get("minReviews")), maxReviews: num(sp.get("maxReviews")), searchId: str(sp.get("searchId")),
    hasWebsite: sp.get("hasWebsite") === null ? undefined : sp.get("hasWebsite") === "true",
    sort: (str(sp.get("sort")) as CompanyFilters["sort"]) ?? "score", order: sp.get("order") === "asc" ? "asc" : "desc",
    page: num(sp.get("page")), pageSize: num(sp.get("pageSize")),
  };
  const r = listCompanies(f);
  return ok({ items: r.items.map(mapCompanyListItem), total: r.total, page: r.page, pageSize: r.pageSize });
});
