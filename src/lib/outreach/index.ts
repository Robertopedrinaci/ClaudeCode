import { config } from "../config";
import { getCompany, latestAnalysis, latestSnapshot, saveMessage, listMessages } from "../db/repo";
import { generateWithLlm } from "./llm";
import { generateWithRules, type Channel, type OutreachInput, type OutreachOpp } from "./rules";

export const CHANNELS: Channel[] = ["email", "linkedin", "whatsapp"];

export const sender = () => ({ name: process.env.OUTREACH_SENDER_NAME || "[Tu nombre]", company: process.env.OUTREACH_SENDER_COMPANY || "" });

export class NoAnalysisError extends Error {}

/** Genera y persiste mensajes personalizados. Con ANTHROPIC_API_KEY usa Claude; si falla o no hay clave, motor de reglas (indicado en `engine`). */
export async function generateOutreach(companyId: string, opts: { channels?: Channel[]; opportunityIds?: string[] } = {}) {
  const company = getCompany(companyId);
  if (!company) throw new Error("Empresa no encontrada");
  const analysis = latestAnalysis(companyId);
  if (!analysis) throw new NoAnalysisError("La empresa aún no está analizada");
  const channels = opts.channels?.length ? opts.channels : CHANNELS;
  let opps: OutreachOpp[] = analysis.opportunities;
  if (opts.opportunityIds?.length) opps = opps.filter((o) => opts.opportunityIds!.includes(o.id));
  const input: OutreachInput = { company, opportunities: opps, signals: latestSnapshot(companyId)?.signals ?? null, sender: sender() };

  let engine = "rules"; let warning: string | null = null; let messages;
  if (config.anthropicKey) {
    try { const r = await generateWithLlm(input, channels); messages = r.messages; engine = `llm:${r.model}`; }
    catch (e) { warning = `Claude no pudo generar el mensaje (${(e as Error).message}); se usó el motor de reglas.`; }
  }
  messages ??= generateWithRules(input, channels);
  const used = opps.slice(0, 3).map((o) => o.id);
  for (const m of messages) saveMessage({ companyId, channel: m.channel, subject: m.subject, body: m.body, opportunityIds: used, engine });
  return { items: listMessages(companyId), engine, warning };
}
