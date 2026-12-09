import { buildDashboardHtml } from "@/lib/report/dashboard-html";

export const dynamic = "force-dynamic";
export async function GET() {
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(buildDashboardHtml(), {
    headers: { "content-type": "text/html; charset=utf-8", "content-disposition": `attachment; filename="prospect-panel-${stamp}.html"` },
  });
}
