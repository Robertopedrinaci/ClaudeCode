import { getCompany, latestAnalysis, latestSnapshot } from "../db/repo";
import { SERVICE_LABELS, type Service } from "../types";

export const SERVICE_DESCRIPTIONS: Record<string, string> = {
  chatbot_whatsapp: "Asistente en WhatsApp que responde al instante, resuelve dudas habituales, recoge los datos de la consulta y avisa a una persona del equipo cuando hace falta.",
  reservas_online: "Sistema de reserva de citas online conectado a la agenda, con confirmaciones y recordatorios automáticos.",
  crm_seguimiento: "CRM sencillo con seguimiento automático: cada consulta queda registrada y recibe recordatorios y mensajes de seguimiento.",
  automatizacion_leads: "Captación y cualificación automática: formularios mejores, respuesta inmediata y derivación de las consultas más valiosas.",
  gestion_resenas: "Flujo para pedir reseñas a clientes satisfechos y borradores de respuesta a las reseñas públicas, con revisión humana.",
  voz_ia_llamadas: "Asistente de voz que atiende llamadas fuera de horario o con el equipo ocupado, toma los datos y agenda o deriva.",
  optimizacion_web: "Mejoras en la web: adaptación a móvil, velocidad, llamadas a la acción y formularios orientados a conseguir consultas.",
  reactivacion_leads: "Campañas automáticas para volver a contactar con clientes y consultas antiguas.",
  atencion_cliente_ia: "Asistente de atención al cliente que responde dudas frecuentes en la web y canales de mensajería.",
  otros: "Mejoras complementarias de presencia digital.",
};

const IMPACT_TEXT: Record<string, string> = {
  alto: "Impacto potencial alto: afecta directamente a la captación o conversión de clientes.",
  medio: "Impacto potencial medio: mejora la eficiencia o la conversión de forma apreciable.",
  bajo: "Impacto potencial bajo: mejora complementaria.",
};

export interface ReportContent {
  version: 1;
  generatedAt: string;
  company: { name: string; category: string | null; address: string | null; phone: string | null; email: string | null; website: string | null; rating: number | null; reviewCount: number | null; socials: Record<string, string> };
  preparedBy: { name: string; company: string };
  summary: string;
  situation: string[];
  findings: { id: string; title: string; problem: string; evidence: string[]; consequence: string; solution: string; service: string; serviceLabel: string; impact: string; impactText: string; confidence: string; severity: number }[];
  recommendations: { service: string; label: string; description: string; addresses: string[] }[];
  nextSteps: string[];
  method: { engine: string; model: string | null; analyzedAt: string; websiteCheckedAt: string | null; source: string; limitations: string[] };
}

const CONF_ORDER: Record<string, number> = { alta: 0, media: 1, baja: 2 };

/** Construye el informe solo con datos persistidos del análisis; no añade cifras ni afirmaciones nuevas. */
export function buildReport(companyId: string): ReportContent {
  const c = getCompany(companyId);
  if (!c) throw new Error("Empresa no encontrada");
  const a = latestAnalysis(companyId);
  if (!a) throw new Error("La empresa aún no está analizada");
  const snap = latestSnapshot(companyId);
  const assess = a.assessment as Record<string, any>;

  const situation: string[] = [];
  const base = [c.category ?? c.niche, c.city].filter(Boolean).join(" · ");
  if (base) situation.push(`Negocio: ${base}.`);
  if (c.rating != null && c.reviewCount != null) situation.push(`Reputación pública: ${c.rating.toFixed(1)}/5 con ${c.reviewCount} reseñas.`);
  situation.push(c.website ? `Sitio web: ${c.website}.` : "No se ha identificado un sitio web propio.");
  for (const k of ["valueProposition", "leadCapture", "reputation", "digitalPresence"] as const) if (typeof assess[k] === "string" && assess[k]) situation.push(assess[k]);
  if (assess.webQuality?.notes) situation.push(`Web (${assess.webQuality.rating ?? "valoración"}): ${assess.webQuality.notes}`);

  const findings = a.opportunities
    .filter((o) => o.type !== "web_inaccesible")
    .sort((x, y) => y.severity - x.severity || (CONF_ORDER[x.confidence] ?? 3) - (CONF_ORDER[y.confidence] ?? 3))
    .map((o) => ({
      id: o.id, title: o.title, problem: o.problem, evidence: o.evidence, consequence: o.consequence, solution: o.solution, service: o.service,
      serviceLabel: SERVICE_LABELS[o.service as Service] ?? o.service, impact: o.impact, impactText: IMPACT_TEXT[o.impact] ?? "", confidence: o.confidence, severity: o.severity,
    }));

  const groups = new Map<string, string[]>();
  for (const f of findings) groups.set(f.service, [...(groups.get(f.service) ?? []), f.title]);
  const recommendations = [...groups.entries()]
    .sort((x, y) => y[1].length - x[1].length)
    .map(([service, addresses]) => ({ service, label: SERVICE_LABELS[service as Service] ?? service, description: SERVICE_DESCRIPTIONS[service] ?? "", addresses }));

  return {
    version: 1, generatedAt: new Date().toISOString(),
    company: { name: c.name, category: c.category ?? c.niche, address: c.address, phone: c.phone, email: c.email, website: c.website, rating: c.rating, reviewCount: c.reviewCount, socials: c.socials },
    preparedBy: { name: process.env.OUTREACH_SENDER_NAME || "", company: process.env.OUTREACH_SENDER_COMPANY || "" },
    summary: a.summary, situation, findings, recommendations,
    nextSteps: [
      "Revisar juntos los hallazgos y confirmar cuáles son relevantes para vuestro día a día.",
      "Priorizar las mejoras de mayor impacto y menor esfuerzo.",
      "Definir un piloto acotado con objetivos medibles antes de ampliar.",
    ],
    method: {
      engine: a.engine, model: a.model, analyzedAt: a.createdAt, websiteCheckedAt: snap?.fetchedAt ?? null,
      source: c.source === "google_places" ? "Google Places" : c.source === "openstreetmap" ? "OpenStreetMap" : c.source,
      limitations: [
        "El análisis se basa únicamente en información pública y en la revisión automática de la página de inicio; no se ha accedido a sistemas internos.",
        "La ausencia de una señal en la web (p. ej. WhatsApp o reservas) es un indicio, no una prueba: puede existir por otros canales.",
        "Los niveles de impacto son estimaciones cualitativas; no se proyectan cifras económicas sin datos del negocio.",
        ...(a.engine === "rules" ? ["Análisis realizado con reglas automáticas, sin interpretación por IA."] : []),
      ],
    },
  };
}
