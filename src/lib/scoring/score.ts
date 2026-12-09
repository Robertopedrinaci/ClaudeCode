import type { CompanyRow } from "../db/repo";
import { confidenceFactor, isAppointmentNiche } from "../analysis/rules";
import type { OpportunityDraft, ScoreComponent, ScoreResult, WebsiteSignals } from "../types";

const clamp = (n: number, lo = 0, hi = 100) => Math.max(lo, Math.min(hi, n));
const HIGH_TICKET = /(clinic|dent|estetic|abogad|inmobil|reform|construc|arquitect|seguro|medic|fisio|veterin|hotel|taller|asesor|gestor)/;
const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");

export const SCORE_DISCLAIMER =
  "Puntuación heurística para priorizar el trabajo comercial, calculada con señales públicas y pesos fijos. No es una medida científica ni una predicción de conversión.";

export function computeScore(args: {
  company: CompanyRow; signals: WebsiteSignals | null; opportunities: OpportunityDraft[]; engine: "llm" | "rules";
}): ScoreResult {
  const { company: c, signals: s, opportunities: opps, engine } = args;
  const components: ScoreComponent[] = [];
  const push = (key: string, label: string, weight: number, value: number, explanation: string) => {
    const v = Math.round(clamp(value));
    components.push({ key, label, weight, value: v, points: Math.round((v * weight) / 100 * 10) / 10, explanation });
  };

  // 1. Severidad ponderada por confianza
  const sev = opps.reduce((a, o) => a + o.severity * confidenceFactor(o.confidence), 0);
  const top = [...opps].sort((a, b) => b.severity - a.severity).slice(0, 3).map((o) => o.title).join("; ");
  push("severidad", "Severidad de los problemas", 30, (sev / 18) * 100,
    opps.length ? `Suma de severidad (1-5) × confianza de ${opps.length} oportunidades = ${sev.toFixed(1)} (tope en 18). Principales: ${top}.` : "No se detectaron problemas con evidencia suficiente.");

  // 2. Número de oportunidades
  push("cantidad", "Número de oportunidades", 15, (opps.length / 8) * 100, `${opps.length} oportunidades detectadas (8 o más = máximo).`);

  // 3. Tamaño / actividad aparente
  const reviews = c.reviewCount;
  if (reviews != null) push("tamano", "Tamaño y actividad aparente", 20, (Math.log10(reviews + 1) / Math.log10(500)) * 100, `${reviews} reseñas${c.rating ? `, valoración ${c.rating.toFixed(1)}` : ""}: se usa como indicador indirecto de volumen de clientes (escala logarítmica, 500 reseñas = máximo).`);
  else push("tamano", "Tamaño y actividad aparente", 20, 35, "Sin datos de reseñas en la fuente (p. ej. OpenStreetMap): se asigna un valor neutro bajo y se reduce la confianza.");

  // 4. Margen de mejora digital (más carencias digitales = más margen)
  if (s?.reachable) {
    const checks = [s.hasViewport, s.https, s.whatsapp.present, s.booking.present, s.chat.present, s.forms.count > 0, s.ctas.length > 0, s.tracking.analytics || s.tracking.gtm, s.tracking.crmOrMarketing.length > 0, !!s.metaDescription];
    const have = checks.filter(Boolean).length;
    push("presencia", "Margen de mejora digital", 15, 100 - (have / checks.length) * 100, `La web cumple ${have} de ${checks.length} elementos básicos (móvil, HTTPS, WhatsApp, reserva, chat, formulario, CTA, analítica, CRM, meta descripción). Menos elementos = más margen.`);
  } else if (!c.website) push("presencia", "Margen de mejora digital", 15, 90, "Sin web identificada: máximo margen de mejora digital.");
  else push("presencia", "Margen de mejora digital", 15, 60, "La web no pudo analizarse; se asigna un valor medio.");

  // 5. Potencial económico (suposición por sector)
  const niche = norm(`${c.niche ?? ""} ${c.category ?? ""}`);
  const high = HIGH_TICKET.test(niche);
  push("potencial", "Potencial económico (sector)", 10, high ? 80 : isAppointmentNiche(c) ? 60 : 50,
    high ? "Sector con ticket medio alto: cada lead recuperado tiene más valor (suposición del sector, no un dato del negocio)." : "Sector con ticket medio estándar (suposición, no un dato del negocio).");

  // 6. Facilidad de contacto
  const email = c.email || s?.emails[0]; const phone = c.phone || s?.phones[0];
  const contact = (email ? 40 : 0) + (phone ? 30 : 0) + (s?.forms.count ? 15 : 0) + (s?.whatsapp.present ? 15 : 0);
  push("contacto", "Facilidad para contactar", 10, contact, `Canales localizados: ${[email && "email", phone && "teléfono", s?.forms.count && "formulario", s?.whatsapp.present && "WhatsApp"].filter(Boolean).join(", ") || "ninguno"}.`);

  const total = Math.round(components.reduce((a, x) => a + x.points, 0));

  // Confianza en el análisis: cuánta información real hay detrás
  let conf = 0; const why: string[] = [];
  if (s?.reachable) { conf += 35; why.push("web analizada"); }
  if (c.reviewCount != null && c.rating != null) { conf += 20; why.push("reseñas"); }
  if (c.phone || c.email) { conf += 15; why.push("contacto"); }
  if (c.address && c.openingHours) { conf += 10; why.push("dirección y horarios"); }
  if (engine === "llm") { conf += 10; why.push("interpretación con IA"); }
  if (s?.pagespeed?.performance != null) { conf += 10; why.push("PageSpeed"); }
  const confidence = clamp(conf);
  const label: ScoreResult["label"] = total >= 75 ? "Muy alta" : total >= 60 ? "Alta" : total >= 40 ? "Media" : "Baja";
  return {
    total, confidence, label, components,
    disclaimer: `${SCORE_DISCLAIMER} Confianza del análisis ${confidence}/100 (${why.join(", ") || "datos mínimos"}).`,
  };
}
