import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { getCompany, listMessages, saveMessage } from "@/lib/db/repo";

type Ctx = { params: Promise<{ id: string }> };
export const GET = wrap(async (_r: Request, ctx: Ctx) => ok({ items: listMessages((await ctx.params).id) }));
/** Persistencia de mensajes. La generación personalizada la construye otro módulo sobre esta tabla. */
export const POST = wrap(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!getCompany(id)) return fail("Empresa no encontrada", 404);
  const p = await parseBody(req, z.object({
    channel: z.enum(["email", "linkedin", "whatsapp"]), subject: z.string().max(300).nullable().optional(), body: z.string().min(1).max(10000),
    opportunityIds: z.array(z.string()).optional(), engine: z.string().max(40).optional(),
  }));
  if ("error" in p) return p.error;
  saveMessage({ companyId: id, ...p.data });
  return ok({ items: listMessages(id) }, 201);
});
