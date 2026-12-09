import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { getCompany, listReports, saveReport } from "@/lib/db/repo";

type Ctx = { params: Promise<{ id: string }> };
export const GET = wrap(async (_r: Request, ctx: Ctx) => ok({ items: listReports((await ctx.params).id) }));
/** Persistencia de informes. La generación del PDF la construye otro módulo sobre esta tabla. */
export const POST = wrap(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!getCompany(id)) return fail("Empresa no encontrada", 404);
  const p = await parseBody(req, z.object({ title: z.string().min(1).max(300), content: z.unknown(), analysisId: z.string().nullable().optional(), filePath: z.string().nullable().optional() }));
  if ("error" in p) return p.error;
  saveReport({ companyId: id, ...p.data });
  return ok({ items: listReports(id) }, 201);
});
