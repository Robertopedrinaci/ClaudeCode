import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { deleteMessage, updateMessage } from "@/lib/db/repo";

type Ctx = { params: Promise<{ id: string }> };
export const PATCH = wrap(async (req: Request, ctx: Ctx) => {
  const p = await parseBody(req, z.object({ subject: z.string().max(300).nullable().optional(), body: z.string().min(1).max(10000).optional() }));
  if ("error" in p) return p.error;
  return updateMessage((await ctx.params).id, p.data) ? ok({ updated: true }) : fail("Mensaje no encontrado", 404);
});
export const DELETE = wrap(async (_r: Request, ctx: Ctx) => (deleteMessage((await ctx.params).id) ? ok({ deleted: true }) : fail("Mensaje no encontrado", 404)));
