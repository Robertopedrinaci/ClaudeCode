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
