import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { getCompany } from "@/lib/db/repo";
import { generateOutreach, NoAnalysisError } from "@/lib/outreach";

export const dynamic = "force-dynamic";
export const maxDuration = 60;
type Ctx = { params: Promise<{ id: string }> };

/** Genera (y guarda) mensajes personalizados a partir de las evidencias del análisis. */
export const POST = wrap(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!getCompany(id)) return fail("Empresa no encontrada", 404);
  const raw = await req.text();
  let body: unknown = {};
  if (raw.trim()) { try { body = JSON.parse(raw); } catch { return fail("Cuerpo JSON inválido", 400); } }
  const r = z.object({ channels: z.array(z.enum(["email", "linkedin", "whatsapp"])).optional(), opportunityIds: z.array(z.string()).optional() }).safeParse(body);
  if (!r.success) return fail("Datos inválidos", 422);
  try { return ok(await generateOutreach(id, r.data), 201); }
  catch (e) { if (e instanceof NoAnalysisError) return fail(e.message, 409); return fail((e as Error).message, 422); }
});
