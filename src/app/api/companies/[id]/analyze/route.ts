import { analyzeCompany } from "@/lib/analysis";
import { fail, ok, wrap } from "@/lib/api";
import { getCompany } from "@/lib/db/repo";
import { mapCompanyDetail } from "@/lib/serialize";

export const dynamic = "force-dynamic";
export const maxDuration = 120;
/** Re-analiza una empresa (vuelve a descargar su web). Síncrono: tarda entre 3 y 40 s. */
export const POST = wrap(async (_r: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  if (!getCompany(id)) return fail("Empresa no encontrada", 404);
  const r = await analyzeCompany(id);
  return ok({ ...r, company: mapCompanyDetail(getCompany(id)!) });
});
