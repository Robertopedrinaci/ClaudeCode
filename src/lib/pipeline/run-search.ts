import { config } from "../config";
import { analyzeCompany } from "../analysis";
import { discover } from "../discovery";
import { getSearch, logActivity, updateSearch, upsertDiscovered } from "../db/repo";
import { nowIso } from "../db/client";

const running = new Map<string, Promise<void>>();

/** Lanza la búsqueda en segundo plano (el proceso Node debe seguir vivo). Idempotente por id. */
export function startSearch(searchId: string): Promise<void> {
  const existing = running.get(searchId);
  if (existing) return existing;
  const p = runSearch(searchId).finally(() => running.delete(searchId));
  running.set(searchId, p);
  return p;
}

async function runSearch(searchId: string) {
  const s = getSearch(searchId);
  if (!s) return;
  updateSearch(searchId, { status: "running" });
  try {
    const res = await discover({ niche: s.niche, location: s.location, limit: s.requestedCount });
    updateSearch(searchId, { provider: res.provider, notes: res.notes });
    if (res.businesses.length === 0) {
      updateSearch(searchId, { status: "completed", finishedAt: nowIso(), notes: [...res.notes, "No se encontraron negocios para esta búsqueda."] });
      return;
    }
    const ids = res.businesses.map((b, i) => upsertDiscovered(b, s.niche, searchId, i + 1).id);
    updateSearch(searchId, { foundCount: ids.length });

    let done = 0; const notes = [...res.notes]; let cursor = 0;
    const worker = async () => {
      while (cursor < ids.length) {
        const id = ids[cursor++];
        try {
          const r = await analyzeCompany(id);
          r.warnings.forEach((w) => notes.push(w));
        } catch (e) {
          notes.push(`Error analizando empresa ${id}: ${(e as Error).message}`);
        }
        done++;
        updateSearch(searchId, { analyzedCount: done, notes: notes.slice(-30) });
      }
    };
    await Promise.all(Array.from({ length: Math.max(1, config.concurrency) }, worker));
    updateSearch(searchId, { status: "completed", finishedAt: nowIso(), notes: notes.slice(-30) });
    logActivity({ type: "search_completed", searchId, description: `Búsqueda completada: ${s.niche} en ${s.location} (${ids.length} empresas)` });
  } catch (e) {
    updateSearch(searchId, { status: "failed", error: (e as Error).message, finishedAt: nowIso() });
    logActivity({ type: "search_completed", searchId, description: `Búsqueda fallida: ${(e as Error).message}` });
  }
}

/** Al arrancar, las búsquedas que quedaron "running" por un reinicio se marcan como fallidas. */
export function recoverInterruptedSearches(list: { id: string; status: string }[]) {
  for (const s of list) if ((s.status === "running" || s.status === "pending") && !running.has(s.id)) updateSearch(s.id, { status: "failed", error: "Interrumpida por reinicio del servidor", finishedAt: nowIso() });
}
