import type { CompanyRow } from "../db/repo";
import type { Confidence, OpportunityDraft, WebsiteSignals } from "../types";

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
/** Negocios cuya captación depende de citas/reservas. */
const APPOINTMENT_NICHE = /(clinic|dent|medic|fisio|psicolog|veterin|estetic|belleza|peluquer|barber|spa|restaur|hotel|optic|abogad|gimnas|autoescuela|taller|podolog|nutri)/;

export const isAppointmentNiche = (c: Pick<CompanyRow, "niche" | "category">) => APPOINTMENT_NICHE.test(norm(`${c.niche ?? ""} ${c.category ?? ""}`));

type Ctx = { company: CompanyRow; signals: WebsiteSignals | null };
const src = (c: CompanyRow) => (c.source === "google_places" ? "Google Places" : "OpenStreetMap");

/**
 * Detecta oportunidades a partir de hechos observados. La ausencia de una señal en la web es un indicio, no una prueba:
 * por eso esas oportunidades llevan confianza "media" y la evidencia explica qué se revisó.
 */
export function detectOpportunities({ company: c, signals: s }: Ctx): OpportunityDraft[] {
  const out: OpportunityDraft[] = [];
  const appt = isAppointmentNiche(c);
  const reviews = c.reviewCount ?? 0;
  const scope = s ? `Páginas revisadas: ${s.pagesFetched.length} (${s.pagesFetched.slice(0, 3).join(", ")}).` : "";
  const add = (o: OpportunityDraft) => out.push(o);

  if (!c.website) {
    add({
      type: "sin_web", title: "Sin página web propia identificada", severity: 4, confidence: c.source === "google_places" ? "media" : "baja", impact: "alto", service: "optimizacion_web",
      problem: "No se ha identificado una página web del negocio, por lo que depende de directorios y buscadores de mapas para captar clientes.",
      evidence: [`${src(c)} no devuelve sitio web para "${c.name}".`, ...(c.source === "google_places" ? [] : ["OpenStreetMap suele estar incompleto: comprobar manualmente que el negocio realmente no tiene web."]), ...(c.phone ? [`Único canal de contacto visible: teléfono ${c.phone}.`] : [])],
      consequence: "Pierde consultas fuera de horario y no puede capturar ni medir demanda propia.",
      solution: "Web sencilla orientada a conversión con formulario, WhatsApp y reserva online conectados a un CRM.",
    });
  }

  if (s && !s.reachable) {
    add({
      type: "web_inaccesible", title: "La web no pudo cargarse en el análisis", severity: 2, confidence: "baja", impact: "medio", service: "optimizacion_web",
      problem: s.blockedStatus ? `La web respondió con HTTP ${s.blockedStatus} al analizador (probable bloqueo anti-bot): no se pudo analizar su contenido. No implica que esté caída.` : "No se pudo descargar la web al analizarla. Puede ser un fallo real o un bloqueo/limitación de red del analizador: verificar manualmente antes de contactar.", evidence: [`URL: ${s.url}`, `Error: ${s.error ?? "desconocido"}`],
      consequence: "Si el fallo es real para los visitantes, se pierde todo el tráfico que llega a la web.",
      solution: "Revisar hosting/dominio y rediseñar la web con monitorización básica.",
    });
  }

  if (s?.reachable) {
    if (!s.hasViewport) add({
      type: "web_no_movil", title: "Web no preparada para móvil", severity: 4, confidence: "alta", impact: "alto", service: "optimizacion_web",
      problem: "La página no declara viewport responsive, lo que suele indicar una experiencia móvil deficiente.",
      evidence: ["No se encontró la etiqueta <meta name=\"viewport\"> en la home."],
      consequence: "La mayoría de búsquedas locales se hacen desde móvil; una web incómoda aumenta el abandono.",
      solution: "Rediseño responsive con CTA de llamada/WhatsApp visibles en móvil.",
    });
    if (!s.https) add({
      type: "sin_https", title: "Web sin HTTPS", severity: 3, confidence: "alta", impact: "medio", service: "optimizacion_web",
      problem: "La web se sirve sin cifrado.", evidence: [`URL final: ${s.finalUrl ?? s.url}`],
      consequence: "Los navegadores avisan de sitio no seguro, restando confianza en formularios y reservas.",
      solution: "Instalar certificado y forzar HTTPS.",
    });
    const slowPS = s.pagespeed?.performance != null && s.pagespeed.performance < 50;
    if ((s.loadMs ?? 0) > 4000 || slowPS) add({
      type: "web_lenta", title: "Web lenta", severity: 3, confidence: slowPS ? "alta" : "baja", impact: "medio", service: "optimizacion_web",
      problem: slowPS ? "PageSpeed móvil indica un rendimiento bajo." : "La descarga del HTML desde el analizador fue lenta (medición puntual desde un servidor, no equivale a la experiencia real del usuario).",
      evidence: [
        ...(s.loadMs ? [`Descarga del HTML: ${(s.loadMs / 1000).toFixed(1)} s (${Math.round((s.htmlBytes ?? 0) / 1024)} KB).`] : []),
        ...(s.pagespeed?.performance != null ? [`PageSpeed móvil: ${s.pagespeed.performance}/100${s.pagespeed.lcpMs ? `, LCP ${(s.pagespeed.lcpMs / 1000).toFixed(1)} s` : ""}.`] : []),
      ],
      consequence: "Cada segundo extra de carga en móvil reduce las conversiones.", solution: "Optimización de rendimiento (imágenes, caché, scripts).",
    });
    if (!s.whatsapp.present) add({
      type: "sin_whatsapp", title: "Sin WhatsApp como canal de contacto", severity: 3, confidence: "media", impact: "alto", service: "chatbot_whatsapp",
      problem: "No se detecta un enlace o botón de WhatsApp para contactar.",
      evidence: [`No se encontraron enlaces wa.me / api.whatsapp.com en la web. ${scope}`],
      consequence: "Se pierden consultas de clientes que prefieren escribir antes que llamar, sobre todo fuera de horario.",
      solution: "Botón de WhatsApp con respuestas automáticas, cualificación y derivación a agenda.",
    });
    if (appt && !s.booking.present) add({
      type: "sin_reservas_online", title: "No hay reserva/cita online visible", severity: 4, confidence: "media", impact: "alto", service: "reservas_online",
      problem: "El negocio depende de citas pero no se detecta un sistema de reserva en la web.",
      evidence: [`No se detectaron integraciones de reserva (Calendly, Doctoralia, TheFork, etc.) ni textos tipo "reservar/pedir cita". ${scope}`],
      consequence: "Cada cita requiere llamada o mensaje manual; se pierden reservas fuera del horario de atención.",
      solution: "Agenda online con recordatorios automáticos y confirmación por WhatsApp/email.",
    });
    if (!s.chat.present) add({
      type: "sin_chat", title: "Sin chat ni asistente en la web", severity: 2, confidence: "media", impact: "medio", service: "atencion_cliente_ia",
      problem: "No se detecta chat en vivo ni chatbot.", evidence: [`No se encontraron scripts de chat conocidos. ${scope}`],
      consequence: "Las dudas de los visitantes quedan sin respuesta inmediata y se pierden leads.",
      solution: "Asistente con IA entrenado con los servicios y precios del negocio que capture datos de contacto.",
    });
    if (s.forms.count === 0) add({
      type: "sin_formulario", title: "Sin formulario de captación", severity: 3, confidence: "media", impact: "medio", service: "automatizacion_leads",
      problem: "No hay formulario de contacto o solicitud en las páginas revisadas.",
      evidence: [`0 formularios detectados. ${scope}`, ...(s.emails.length ? [`Contacto por email visible: ${s.emails[0]}`] : [])],
      consequence: "Los visitantes que no quieren llamar no tienen una vía sencilla de dejar sus datos.",
      solution: "Formulario corto con respuesta automática inmediata y asignación de lead.",
    });
    else if (!s.forms.hasPhoneField || s.forms.onlyEmailOrSearch) add({
      type: "formulario_deficiente", title: "Formulario poco optimizado", severity: 2, confidence: "media", impact: "medio", service: "optimizacion_web",
      problem: "El formulario no recoge los datos necesarios para cualificar y contactar rápido.",
      evidence: [`Campos detectados: ${s.forms.fields.join(", ") || "ninguno"}.`, s.forms.hasPhoneField ? "Incluye teléfono." : "No incluye campo de teléfono.", s.forms.hasMessageField ? "Incluye mensaje." : "No incluye campo de mensaje/motivo."],
      consequence: "Leads incompletos obligan a un segundo contacto y se enfrían.", solution: "Formulario con motivo de consulta, teléfono y respuesta automática.",
    });
    if (s.forms.count > 0 && s.tracking.crmOrMarketing.length === 0) add({
      type: "sin_crm_visible", title: "Sin señales de CRM o seguimiento automatizado", severity: 2, confidence: "baja", impact: "medio", service: "crm_seguimiento",
      problem: "Los formularios no parecen conectados a herramientas de CRM/marketing (HubSpot, Mailchimp, etc.).",
      evidence: ["No se detectaron scripts de CRM ni email marketing en el código de la web (no es posible ver la configuración interna)."],
      consequence: "Si los leads se gestionan a mano, el seguimiento depende de la memoria del equipo.", solution: "CRM con secuencias automáticas de seguimiento y recordatorios.",
    });
    if (s.ctas.length === 0) add({
      type: "cta_debil", title: "Sin llamadas a la acción claras", severity: 3, confidence: "media", impact: "medio", service: "optimizacion_web",
      problem: "No se encontraron botones o enlaces claros de contacto/reserva/presupuesto.", evidence: [`0 CTAs detectados con palabras como contactar, reservar, cita, presupuesto. ${scope}`],
      consequence: "El visitante no sabe cuál es el siguiente paso y abandona.", solution: "CTA principal visible en cabecera y bloques clave.",
    });
    // Un único indicio débil (p. ej. falta de <h1> en webs con maquetador que usan <h2>) no basta: exigir al menos dos.
    const weakH1 = !s.h1?.length, weakMeta = !s.metaDescription, weakText = s.textLength < 400;
    if ([weakH1, weakMeta, weakText].filter(Boolean).length >= 2 || weakText) add({
      type: "propuesta_poco_clara", title: "Propuesta de valor poco clara", severity: 2, confidence: weakText ? "media" : "baja", impact: "medio", service: "optimizacion_web",
      problem: "La home carece de titular principal, descripción o contenido suficiente para entender qué ofrece el negocio.",
      evidence: [`H1: ${s.h1?.[0] ? `"${s.h1[0]}"` : "no encontrado"}.`, `Meta descripción: ${s.metaDescription ? "presente" : "ausente"}.`, `Texto visible: ~${s.textLength} caracteres.`],
      consequence: "Menor conversión y peor posicionamiento local.", solution: "Reescribir la propuesta de valor y estructura de la home.",
    });
    if (!s.tracking.analytics && !s.tracking.gtm && !s.tracking.metaPixel) add({
      type: "sin_analitica", title: "Sin analítica ni píxeles de seguimiento", severity: 1, confidence: "media", impact: "bajo", service: "otros",
      problem: "No se detecta Google Analytics, GTM ni píxel de Meta.", evidence: ["No se encontraron scripts de analítica en la home."],
      consequence: "No se puede medir qué canales traen clientes ni hacer remarketing.", solution: "Instalar analítica y seguimiento de conversiones.",
    });
    const noAltPct = s.imagesTotal >= 5 ? Math.round((s.imagesWithoutAlt / s.imagesTotal) * 100) : 0;
    if (noAltPct >= 60) add({
      type: "seo_basico", title: "Imágenes sin texto alternativo", severity: 1, confidence: "alta", impact: "bajo", service: "optimizacion_web",
      problem: "La mayoría de imágenes carece de atributo alt.", evidence: [`${s.imagesWithoutAlt} de ${s.imagesTotal} imágenes sin alt (${noAltPct}%).`],
      consequence: "Peor accesibilidad y SEO de imágenes.", solution: "Completar alt y revisar SEO on-page.",
    });
    if (s.phones.length > 0 && !s.whatsapp.present && !s.booking.present && !s.chat.present && s.forms.count === 0) add({
      type: "solo_telefono", title: "Contacto solo por teléfono", severity: 3, confidence: "media", impact: "alto", service: "voz_ia_llamadas",
      problem: "La única vía visible para contactar es la llamada, con riesgo de llamadas perdidas fuera de horario o en picos.",
      evidence: [`Teléfono visible: ${s.phones[0]}.`, "Sin formulario, WhatsApp, chat ni reserva online detectados."],
      consequence: "Cada llamada no atendida es una oportunidad potencialmente perdida (no se puede medir desde fuera cuántas).",
      solution: "Agente de voz/contestador IA con recogida de datos y agenda automática.",
    });
  }

  const hasSocials = Object.keys({ ...(c.socials ?? {}), ...(s?.socials ?? {}) }).length > 0;
  if (s?.reachable && !hasSocials) add({
    type: "rrss_ausentes", title: "Sin redes sociales enlazadas", severity: 2, confidence: "media", impact: "bajo", service: "otros",
    problem: "No se enlazan perfiles sociales desde la web ni constan en la ficha.", evidence: ["No se encontraron enlaces a Facebook, Instagram, LinkedIn, etc."],
    consequence: "Se pierde un canal de prueba social y contacto.", solution: "Crear/enlazar perfiles y automatizar contenidos y respuestas.",
  });

  if (c.rating != null && c.rating < 4.0 && reviews >= 10) add({
    type: "reputacion_mejorable", title: "Reputación online mejorable", severity: 3, confidence: "alta", impact: "alto", service: "gestion_resenas",
    problem: "La valoración media queda por debajo de lo que esperan los clientes antes de contactar.",
    evidence: [`Valoración ${c.rating.toFixed(1)}/5 con ${reviews} reseñas (${src(c)}).`],
    consequence: "Muchos clientes descartan negocios por debajo de 4,0 antes de contactar.", solution: "Sistema de solicitud de reseñas tras el servicio y gestión/respuesta a reseñas críticas.",
  });
  if (c.source === "google_places" && reviews < 15) add({
    type: "pocas_resenas", title: "Pocas reseñas para su mercado", severity: 2, confidence: "media", impact: "medio", service: "gestion_resenas",
    problem: "Volumen de reseñas bajo, lo que limita visibilidad local y confianza.", evidence: [`${reviews} reseñas en Google Places.`],
    consequence: "Menor posicionamiento en Maps frente a competidores con más reseñas.", solution: "Flujo automático para pedir reseñas tras cada cita o venta.",
  });
  if (reviews >= 100 && s?.reachable && s.tracking.crmOrMarketing.length === 0 && !s.emails.length) add({
    type: "reactivacion_leads", title: "Base de clientes sin estrategia visible de reactivación", severity: 2, confidence: "baja", impact: "medio", service: "reactivacion_leads",
    problem: `Con ${reviews} reseñas el negocio tiene un histórico amplio de clientes, pero no hay señales públicas de captación de datos o email marketing.`,
    evidence: [`${reviews} reseñas en ${src(c)}.`, "Sin herramientas de email marketing/CRM detectadas en la web."],
    consequence: "Clientes antiguos no se reactivan y se pierden ventas recurrentes.", solution: "Campañas automáticas de reactivación segmentadas por última visita.",
  });

  return out;
}

const CONF: Record<Confidence, number> = { alta: 1, media: 0.8, baja: 0.5 };
export const confidenceFactor = (c: Confidence) => CONF[c];
