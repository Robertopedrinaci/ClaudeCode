import { config } from "./config";

export const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function fetchWithTimeout(url: string, init: RequestInit & { timeoutMs?: number } = {}) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), init.timeoutMs ?? config.fetchTimeoutMs);
  try {
    return await fetch(url, { ...init, signal: ctrl.signal });
  } catch (e) {
    const err = e as Error & { cause?: { code?: string; message?: string } };
    let host = url; try { host = new URL(url).host; } catch { /* url inválida */ }
    const reason = err.name === "AbortError" ? "timeout" : err.cause?.code || err.cause?.message || err.message;
    throw new Error(`No se pudo conectar con ${host} (${reason})`);
  } finally {
    clearTimeout(t);
  }
}

/** GET/POST con reintentos para servicios públicos con límite de uso (Nominatim/Overpass: 429, 5xx y códigos no estándar del proxy). */
export async function fetchRetry(url: string, init: RequestInit & { timeoutMs?: number } = {}, tries = 4) {
  let last: Response | undefined;
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetchWithTimeout(url, init);
      if (res.ok || (res.status < 500 && res.status !== 429)) return res;
      last = res;
    } catch (e) {
      if (i === tries - 1) throw e;
    }
    await sleep(1500 * 2 ** i);
  }
  if (!last) throw new Error(`No se pudo conectar con ${url}`);
  return last;
}
