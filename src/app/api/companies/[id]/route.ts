import { fail, ok, wrap } from "@/lib/api";
import { deleteCompany, getCompany, listMessages, listNotes, listReports, listActivity } from "@/lib/db/repo";
import { mapCompanyDetail } from "@/lib/serialize";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = wrap(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  const c = getCompany(id);
  if (!c) return fail("Empresa no encontrada", 404);
  return ok({ ...mapCompanyDetail(c), notes: listNotes(id), messages: listMessages(id), reports: listReports(id).map(({ content: _c, ...r }) => r), activity: listActivity(30, id) });
});

export const DELETE = wrap(async (_req: Request, ctx: Ctx) => {
  const { id } = await ctx.params;
  if (!getCompany(id)) return fail("Empresa no encontrada", 404);
  deleteCompany(id);
  return ok({ deleted: true });
});
