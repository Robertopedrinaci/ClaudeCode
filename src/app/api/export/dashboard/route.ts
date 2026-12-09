import { buildDashboardHtml, DASHBOARD_FILENAME } from "@/lib/report/dashboard-html";

export const dynamic = "force-dynamic";
export async function GET() {
  return new Response(buildDashboardHtml(), {
    headers: { "content-type": "text/html; charset=utf-8", "content-disposition": `attachment; filename="${DASHBOARD_FILENAME}"` },
  });
}
