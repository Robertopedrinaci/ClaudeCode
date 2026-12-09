import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { CRM_STAGES } from "@/lib/types";
import { updateCrm } from "@/lib/db/repo";
import { mapCompanyListItem } from "@/lib/serialize";

const Body = z.object({
  stage: z.enum(CRM_STAGES).optional(), owner: z.string().max(120).nullable().optional(), nextAction: z.string().max(500).nullable().optional(),
  followUpDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
});

export const PATCH = wrap(async (req: Request, ctx: { params: Promise<{ id: string }> }) => {
  const { id } = await ctx.params;
  const p = await parseBody(req, Body);
  if ("error" in p) return p.error;
  const c = updateCrm(id, p.data);
  return c ? ok(mapCompanyListItem(c)) : fail("Empresa no encontrada", 404);
});
