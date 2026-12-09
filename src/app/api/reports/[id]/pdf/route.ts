import { NextResponse } from "next/server";
import { fail, wrap } from "@/lib/api";
import { getReport } from "@/lib/db/repo";
import { renderReportPdf } from "@/lib/report/pdf";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export const GET = wrap(async (_r: Request, ctx: Ctx) => {
  const r = getReport((await ctx.params).id);
  if (!r) return fail("Informe no encontrado", 404);
  const pdf = await renderReportPdf(r.content);
  const name = r.title.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").toLowerCase() || "informe";
  return new NextResponse(new Uint8Array(pdf), { headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${name}.pdf"`, "Cache-Control": "no-store" } });
});
