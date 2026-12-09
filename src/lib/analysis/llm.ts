import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config } from "../config";
import type { CompanyRow } from "../db/repo";
import { SERVICES, type OpportunityDraft, type WebsiteSignals } from "../types";

const OppSchema = z.object({
  type: z.string().min(2).max(60),
  title: z.string().min(3).max(140),
  problem: z.string().min(5),
  evidence: z.array(z.string().min(3)).min(1),
  consequence: z.string().min(5),
  solution: z.string().min(5),
  service: z.enum(SERVICES).catch("otros"),
  impact: z.enum(["bajo", "medio", "alto"]).catch("medio"),
  severity: z.coerce.number().int().min(1).max(5).catch(2),
  confidence: z.enum(["baja", "media", "alta"]).catch("media"),
});

const ResultSchema = z.object({
  summary: z.string().min(20),
  assessment: z.object({
    webQuality: z.object({ rating: z.enum(["deficiente", "mejorable", "correcta", "buena"]).catch("mejorable"), notes: z.string() }).optional(),
    valueProposition: z.string().optional(),
    leadCapture: z.string().optional(),
    reputation: z.string().optional(),
    digitalPresence: z.string().optional(),
  }),
  opportunities: z.array(OppSchema).max(12),
});
export type LlmAnalysis = z.infer<typeof ResultSchema>;

const SYSTEM = `Eres analista comercial senior de una consultora de IA y automatización para pymes. Analizas un negocio real a partir de DATOS OBSERVADOS que te proporciono y devuelves un diagnóstico honesto.
Reglas estrictas:
- Usa SOLO los hechos del JSON de entrada. No inventes datos, cifras, herramientas ni problemas. Si algo no se puede saber desde fuera (p. ej. si responden reseñas o llamadas), no lo afirmes; como mucho plantéalo como hipótesis con confianza "baja".
- La ausencia de una señal en la web es un indicio, no una prueba: usa confianza "media" o "baja" y explica qué se revisó.
- Cada oportunidad debe citar evidencia concreta (hechos del JSON) y explicar por qué es un problema comercial para ESTE negocio y sector.
- Puedes aceptar, matizar o descartar las oportunidades candidatas (reglas) y añadir otras justificables. Descarta las que no tengan sentido para el negocio.
- "impact" es cualitativo (bajo/medio/alto); no inventes importes en euros.
- Escribe en español, claro y directo, sin jerga vacía.
- service debe ser uno de: ${SERVICES.join(", ")}.
Responde ÚNICAMENTE con un objeto JSON con esta forma:
{"summary": string (3-5 frases con situación y conclusión comercial),
 "assessment": {"webQuality": {"rating": "deficiente|mejorable|correcta|buena", "notes": string}, "valueProposition": string, "leadCapture": string, "reputation": string, "digitalPresence": string},
 "opportunities": [{"type": "snake_case", "title": string, "problem": string, "evidence": [string], "consequence": string, "solution": string, "service": string, "impact": "bajo|medio|alto", "severity": 1-5, "confidence": "baja|media|alta"}]}`;

export function llmEnabled() { return !!config.anthropicKey; }

function extractJson(text: string): unknown {
  const s = text.indexOf("{"); const e = text.lastIndexOf("}");
  if (s < 0 || e < 0) throw new Error("La respuesta del modelo no contiene JSON");
  return JSON.parse(text.slice(s, e + 1));
}

export async function analyzeWithLlm(input: {
  company: CompanyRow; signals: WebsiteSignals | null; textExcerpt: string; candidates: OpportunityDraft[];
}): Promise<{ result: LlmAnalysis; model: string }> {
  const { company: c, signals: s } = input;
  const facts = {
    negocio: {
      nombre: c.name, nicho: c.niche, categoria: c.category, direccion: c.address, telefono: c.phone, email: c.email, web: c.website,
      valoracion: c.rating, num_resenas: c.reviewCount, horarios: c.openingHours, redes_ficha: c.socials, fuente: c.source,
      campos_no_disponibles_en_fuente: c.missingFields,
    },
    web: s ? { ...s, pagespeed: s.pagespeed ?? "no consultado" } : "El negocio no tiene web identificada",
    texto_visible_web_extracto: input.textExcerpt.slice(0, 3500),
    oportunidades_candidatas_por_reglas: input.candidates,
  };
  const client = new Anthropic({ apiKey: config.anthropicKey });
  const msg = await client.messages.create({
    model: config.anthropicModel, max_tokens: 4000, system: SYSTEM,
    messages: [{ role: "user", content: `DATOS OBSERVADOS:\n${JSON.stringify(facts, null, 1)}` }],
  });
  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const result = ResultSchema.parse(extractJson(text));
  return { result, model: config.anthropicModel };
}

export function llmToDrafts(r: LlmAnalysis): OpportunityDraft[] {
  return r.opportunities.map((o) => ({ ...o, severity: o.severity as OpportunityDraft["severity"] }));
}
