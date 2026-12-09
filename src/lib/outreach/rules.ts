import type { CompanyRow } from "../db/repo";
import type { WebsiteSignals } from "../types";

export type Channel = "email" | "linkedin" | "whatsapp";
export interface OutreachOpp { id: string; type: string; title: string; problem: string; evidence: string[]; severity: number; confidence: string; service: string }
export interface OutreachInput { company: CompanyRow; opportunities: OutreachOpp[]; signals: WebsiteSignals | null; sender: { name: string; company: string } }
export interface GeneratedMessage { channel: Channel; subject: string | null; body: string }

const CONF_W: Record<string, number> = { alta: 1, media: 0.75, baja: 0.4 };
/** Tipos que no deben usarse como gancho: no son un hecho comprobado (sin_https puede ser un falso positivo si el sitio bloquea al analizador y solo responde por http). */
const NOT_HOOKS = new Set(["sin_https", "web_inaccesible", "sin_analitica", "seo_basico", "rrss_ausentes"]);

/** Elige las oportunidades más sólidas para usar de gancho (severidad × confianza). */
export function pickFocus(opps: OutreachOpp[], max = 2): OutreachOpp[] {
  return opps
    .filter((o) => !NOT_HOOKS.has(o.type) && o.confidence !== "baja")
    .sort((a, b) => b.severity * (CONF_W[b.confidence] ?? 0.5) - a.severity * (CONF_W[a.confidence] ?? 0.5))
    .slice(0, max);
}

interface Hook { observation: string; question: string }

/** Frases basadas solo en lo observable desde fuera; nunca afirman cómo gestionan internamente leads o llamadas. */
function hookFor(o: OutreachOpp, c: CompanyRow, s: WebsiteSignals | null): Hook {
  const rating = c.rating != null ? c.rating.toFixed(1).replace(".", ",") : null;
  switch (o.type) {
    case "sin_web": return { observation: "no he encontrado una web propia vuestra", question: "¿Los clientes nuevos os llegan sobre todo por teléfono y recomendación?" };
    case "web_no_movil": return { observation: "al revisar vuestra web, parece que no está adaptada a móvil", question: "¿Habéis notado que se pierdan consultas desde el teléfono?" };
    case "sin_https": return { observation: "vuestra web carga sin HTTPS, y el navegador la marca como no segura", question: "¿Lo tenéis en el radar?" };
    case "web_lenta": return { observation: s?.loadMs ? `vuestra web tardó unos ${(s.loadMs / 1000).toFixed(1).replace(".", ",")} s en responder en mi revisión` : "vuestra web me ha parecido lenta al cargar", question: "¿Lo habéis medido alguna vez?" };
    case "sin_whatsapp": return { observation: "en vuestra web no he visto WhatsApp como forma de contacto", question: "¿Os escriben clientes por ahí o lo gestionáis solo por teléfono y email?" };
    case "sin_reservas_online": return { observation: "no he visto forma de pedir cita o reservar online desde la web", question: "¿Hoy todo el proceso de cita pasa por llamada?" };
    case "sin_chat": return { observation: "no he visto chat ni asistente en la web para resolver dudas al momento", question: "¿Las consultas fuera de horario os las encontráis al día siguiente?" };
    case "sin_formulario": return { observation: "en la web no he encontrado ningún formulario de contacto", question: "¿Cómo recogéis hoy las consultas que llegan por la web?" };
    case "formulario_deficiente": return { observation: "el formulario de contacto de vuestra web pide muy pocos datos para cualificar la consulta", question: "¿Os llegan consultas con la información suficiente para responder a la primera?" };
    case "cta_debil": return { observation: "en la home no he visto un botón claro para contactar o pedir cita", question: "¿Es el camino que queréis que siga un visitante nuevo?" };
    case "solo_telefono": return { observation: "el teléfono parece la única vía de contacto visible en la web", question: "¿Qué pasa con las llamadas que entran con el equipo ocupado o fuera de horario?" };
    case "propuesta_poco_clara": return { observation: "me ha costado ver en la home qué os diferencia", question: "¿Qué os gustaría que entendiera un cliente nuevo en los primeros segundos?" };
    case "sin_crm_visible": return { observation: "no veo en la web señales de seguimiento automatizado de las consultas", question: "¿Cómo hacéis hoy el seguimiento de quien pide información y no reserva?" };
    case "reputacion_mejorable": return { observation: rating ? `vuestra valoración pública es de ${rating} sobre 5` : "vuestra valoración pública tiene margen de mejora", question: "¿Respondéis a las reseñas de forma sistemática?" };
    case "pocas_resenas": return { observation: c.reviewCount != null ? `solo aparecen ${c.reviewCount} reseñas públicas vuestras` : "tenéis pocas reseñas públicas", question: "¿Pedís reseñas a los clientes satisfechos de forma activa?" };
    case "reactivacion_leads": return { observation: "no he visto señales de campañas para recuperar a clientes antiguos", question: "¿Tenéis algún sistema para volver a contactar a quien ya os conoce?" };
    default: return { observation: o.title.charAt(0).toLowerCase() + o.title.slice(1).replace(/\.$/, ""), question: "¿Es algo que tengáis ya identificado?" };
  }
}

/** Dato real y verificable para abrir la conversación (valoración/reseñas altas). */
function opener(c: CompanyRow): string | null {
  if (c.rating != null && c.reviewCount != null && c.rating >= 4.3 && c.reviewCount >= 30) {
    return `${c.reviewCount} reseñas con un ${c.rating.toFixed(1).replace(".", ",")} de media dicen mucho de ${c.name}.`;
  }
  return null;
}

const sign = (s: { name: string; company: string }) => `${s.name}${s.company ? ` · ${s.company}` : ""}`;

export function generateWithRules(input: OutreachInput, channels: Channel[]): GeneratedMessage[] {
  const { company: c, signals, sender } = input;
  const focus = pickFocus(input.opportunities);
  const main = focus[0];
  if (!main) throw new Error("No hay oportunidades suficientemente sólidas para personalizar un mensaje: revisa el análisis o escribe el mensaje manualmente.");
  const h = hookFor(main, c, signals);
  const h2 = focus[1] ? hookFor(focus[1], c, signals) : null;
  const op = opener(c);
  const out: GeneratedMessage[] = [];
  for (const ch of channels) {
    if (ch === "email") {
      out.push({
        channel: "email", subject: `Una duda sobre ${c.name}`,
        body: [
          "Hola,", "",
          `${op ? `${op} Al revisar vuestra presencia online, ` : `Estuve revisando la presencia online de ${c.name} y `}${h.observation}${h2 ? ` y ${h2.observation}` : ""}.`,
          "", `${h.question} Os lo pregunto porque trabajo ayudando a negocios como el vuestro a ganar tiempo y no perder consultas con automatización e IA, y creo que aquí hay algo que podría ayudaros.`,
          "", "Si os encaja, os paso un par de ideas concretas, sin compromiso.", "", "Un saludo,", sign(sender),
        ].join("\n"),
      });
    } else if (ch === "linkedin") {
      let body = `Hola, estuve viendo ${c.name} y ${h.observation}. ¿Os importa que os comparta una idea al respecto? ${sender.name}`;
      if (body.length > 300) body = `Hola, estuve viendo ${c.name} y ${h.observation}. ¿Os importa que os comparta una idea? ${sender.name}`;
      out.push({ channel: "linkedin", subject: null, body });
    } else {
      out.push({ channel: "whatsapp", subject: null, body: `Hola, soy ${sender.name}. Estaba mirando ${c.name} y ${h.observation}. ${h.question} Si os interesa os cuento una idea rápida.` });
    }
  }
  return out;
}
