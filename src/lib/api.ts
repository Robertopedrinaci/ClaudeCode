import { NextResponse } from "next/server";
import { z } from "zod";

export const ok = (data: unknown, status = 200) => NextResponse.json(data, { status });
export const fail = (message: string, status = 400, details?: unknown) => NextResponse.json({ error: message, details }, { status });

export async function parseBody<T extends z.ZodTypeAny>(req: Request, schema: T): Promise<{ data: z.infer<T> } | { error: NextResponse }> {
  let raw: unknown;
  try { raw = await req.json(); } catch { return { error: fail("Cuerpo JSON inválido", 400) }; }
  const r = schema.safeParse(raw);
  if (!r.success) return { error: fail("Datos inválidos", 422, r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`)) };
  return { data: r.data };
}

export function wrap<A extends unknown[]>(fn: (...a: A) => Promise<NextResponse> | NextResponse) {
  return async (...a: A) => {
    try { return await fn(...a); } catch (e) {
      console.error("[api]", e);
      return fail((e as Error).message || "Error interno", 500);
    }
  };
}
