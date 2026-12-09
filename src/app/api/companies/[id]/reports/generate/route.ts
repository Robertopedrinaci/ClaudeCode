import { fail, ok, wrap } from "@/lib/api";
import { getCompany, latestAnalysis, listReports, saveReport } from "@/lib/db/repo";
import { buildReport } from "@/lib/report/build";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

/** Crea y guarda un informe comercial estructurado; el PDF se renderiza desde él en /api/reports/:id/pdf. */
export const POST = wrap(async (_r: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const c = getCompany(id);
  if (!c) return fail("Empresa no encontrada", 404);
  const a = latestAnalysis(id);
  if (!a) return fail("La empresa aún no está analizada", 409);
  const content = buildReport(id);
  saveReport({ companyId: id, analysisId: a.id, title: `Informe comercial – ${c.name}`, content });
  return ok({ items: listReports(id).map(({ content: _c, ...r }) => r) }, 201);
});
