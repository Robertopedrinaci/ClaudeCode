import { z } from "zod";
import { fail, ok, parseBody, wrap } from "@/lib/api";
import { createSearch, listSearches } from "@/lib/db/repo";
import { recoverInterruptedSearches, startSearch } from "@/lib/pipeline/run-search";
import { mapSearch } from "@/lib/serialize";

export const dynamic = "force-dynamic";
const Body = z.object({ niche: z.string().trim().min(2).max(120), location: z.string().trim().min(2).max(120), count: z.coerce.number().int().min(1).max(60).default(20) });

export const GET = wrap(async () => {
  const list = listSearches();
  recoverInterruptedSearches(list);
  return ok({ items: listSearches().map(mapSearch) });
});

export const POST = wrap(async (req: Request) => {
  const p = await parseBody(req, Body);
  if ("error" in p) return p.error;
  const s = createSearch(p.data.niche, p.data.location, p.data.count);
  void startSearch(s.id);
  return ok(mapSearch(s), 202);
});
