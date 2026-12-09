import { fail, ok, wrap } from "@/lib/api";
import { getSearch, searchCompanies } from "@/lib/db/repo";
import { mapCompanyListItem, mapSearch } from "@/lib/serialize";

export const dynamic = "force-dynamic";
export const GET = wrap(async (_req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const s = getSearch(id);
  if (!s) return fail("Búsqueda no encontrada", 404);
  return ok({ ...mapSearch(s), companies: searchCompanies(id).map(mapCompanyListItem) });
});
