import { ok, wrap } from "@/lib/api";
import { listActivity } from "@/lib/db/repo";

export const dynamic = "force-dynamic";
export const GET = wrap(async (req: Request) => {
  const limit = Number(new URL(req.url).searchParams.get("limit") ?? 30);
  return ok({ items: listActivity(Math.min(limit || 30, 200)) });
});
