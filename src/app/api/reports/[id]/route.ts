import { fail, ok, wrap } from "@/lib/api";
import { deleteReport, getReport } from "@/lib/db/repo";

type Ctx = { params: Promise<{ id: string }> };
export const GET = wrap(async (_r: Request, ctx: Ctx) => { const r = getReport((await ctx.params).id); return r ? ok(r) : fail("Informe no encontrado", 404); });
export const DELETE = wrap(async (_r: Request, ctx: Ctx) => (deleteReport((await ctx.params).id) ? ok({ deleted: true }) : fail("Informe no encontrado", 404)));
