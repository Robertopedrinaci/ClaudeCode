import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { addNote, getCompany, listNotes } from "@/lib/db/repo";

type Ctx = { params: Promise<{ id: string }> };
export const GET = wrap(async (_r: Request, ctx: Ctx) => ok({ items: listNotes((await ctx.params).id) }));
export const POST = wrap(async (req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!getCompany(id)) return fail("Empresa no encontrada", 404);
  const p = await parseBody(req, z.object({ body: z.string().trim().min(1).max(5000), author: z.string().max(120).optional() }));
  if ("error" in p) return p.error;
  addNote(id, p.data.body, p.data.author);
  return ok({ items: listNotes(id) }, 201);
});
