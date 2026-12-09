import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { config } from "../config";
import type { Channel, GeneratedMessage, OutreachInput } from "./rules";
import { pickFocus } from "./rules";

const Out = z.object({
  email: z.object({ subject: z.string().min(3).max(120), body: z.string().min(40).max(1200) }).optional(),
  linkedin: z.object({ body: z.string().min(20).max(300) }).optional(),
  whatsapp: z.object({ body: z.string().min(20).max(500) }).optional(),
});

const SYSTEM = `Redactas mensajes de primer contacto en frío (en español de España, tuteo/vosotros natural) de parte de una consultora de IA y automatización para pymes.
Reglas estrictas:
- Usa SOLO los hechos del JSON. No inventes cifras, nombres de personas, clientes, resultados ni herramientas. Todo número del mensaje debe estar en los datos.
- Menciona UN detalle concreto y verificable del negocio y UNA posible oportunidad. No afirmes lo que no se puede ver desde fuera (p. ej. que no responden llamadas o reseñas): plantéalo como pregunta o hipótesis.
- Abre una conversación; no vendas ni describas servicios en detalle. Termina con una pregunta o propuesta pequeña.
- Breve y humano: email 60-100 palabras, LinkedIn máx. 280 caracteres, WhatsApp 30-60 palabras. Sin emojis, sin frases hechas ("espero que estés bien", "somos líderes"), sin sonar a plantilla ni a automatizado.
- No incluyas enlaces. Firma con el remitente indicado (email); en LinkedIn/WhatsApp solo el nombre al final si encaja.
Responde ÚNICAMENTE con JSON: {"email":{"subject":string,"body":string},"linkedin":{"body":string},"whatsapp":{"body":string}} incluyendo solo los canales pedidos.`;

function factsOf(input: OutreachInput) {
  const c = input.company; const s = input.signals;
  return {
    negocio: { nombre: c.name, categoria: c.category ?? c.niche, ciudad: c.city, valoracion: c.rating, num_resenas: c.reviewCount, tiene_web: !!c.website, telefono_visible: !!c.phone },
    web: s ? { tiempo_carga_ms: s.loadMs, titulo: s.title, h1: s.h1, whatsapp: s.whatsapp.present, formularios: s.forms.count, reserva_online: s.booking.present, chat: s.chat.present, adaptada_movil: s.hasViewport, https: s.https } : null,
    oportunidades: pickFocus(input.opportunities, 3).map((o) => ({ titulo: o.title, problema: o.problem, evidencia: o.evidence, confianza: o.confidence })),
    remitente: input.sender,
  };
}

/** Todo número del mensaje debe aparecer en los datos de entrada (control anti-invención). */
export function numbersGrounded(text: string, facts: string): boolean {
  const norm = (x: string) => x.replace(",", ".");
  const f = norm(facts);
  return (text.match(/\d+(?:[.,]\d+)?/g) ?? []).every((n) => f.includes(norm(n)));
}

export async function generateWithLlm(input: OutreachInput, channels: Channel[]): Promise<{ messages: GeneratedMessage[]; model: string }> {
  if (!pickFocus(input.opportunities).length) throw new Error("Sin oportunidades sólidas para personalizar");
  const facts = factsOf(input);
  const factsJson = JSON.stringify(facts, null, 1);
  const client = new Anthropic({ apiKey: config.anthropicKey });
  const msg = await client.messages.create({
    model: config.anthropicModel, max_tokens: 1500, system: SYSTEM,
    messages: [{ role: "user", content: `Canales pedidos: ${channels.join(", ")}\n\nDATOS:\n${factsJson}` }],
  });
  const text = msg.content.map((b) => (b.type === "text" ? b.text : "")).join("");
  const s = text.indexOf("{"); const e = text.lastIndexOf("}");
  if (s < 0 || e < 0) throw new Error("La respuesta del modelo no contiene JSON");
  const parsed = Out.parse(JSON.parse(text.slice(s, e + 1)));
  const messages: GeneratedMessage[] = [];
  for (const ch of channels) {
    const m = parsed[ch];
    if (!m) throw new Error(`Falta el canal ${ch} en la respuesta`);
    if (!numbersGrounded(m.body, factsJson)) throw new Error(`El mensaje de ${ch} contiene cifras que no constan en los datos`);
    messages.push({ channel: ch, subject: "subject" in m ? m.subject : null, body: m.body.trim() });
  }
  return { messages, model: config.anthropicModel };
}
