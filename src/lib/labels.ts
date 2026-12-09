/** Etiquetas legibles para los tipos de problema (opportunity.type). Los tipos nuevos generados por el LLM caen al título guardado. */
export const PROBLEM_LABELS: Record<string, string> = {
  sin_web: "Sin web propia", web_inaccesible: "Web no accesible", web_no_movil: "Web no adaptada a móvil", sin_https: "Sin HTTPS",
  web_lenta: "Web lenta", sin_whatsapp: "Sin WhatsApp", sin_reservas_online: "Sin reserva online", sin_chat: "Sin chat/asistente",
  sin_formulario: "Sin formulario", formulario_deficiente: "Formulario poco optimizado", sin_crm_visible: "Sin CRM/seguimiento visible",
  cta_debil: "Sin llamadas a la acción", propuesta_poco_clara: "Propuesta poco clara", sin_analitica: "Sin analítica", seo_basico: "SEO básico",
  solo_telefono: "Contacto solo por teléfono", rrss_ausentes: "Sin redes sociales", reputacion_mejorable: "Reputación mejorable",
  pocas_resenas: "Pocas reseñas", reactivacion_leads: "Sin reactivación de clientes",
};
