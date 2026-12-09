export const CRM_STAGES = [
  "nueva", "analizada", "prioritaria", "contactada", "respondio", "reunion", "propuesta", "ganada", "perdida",
] as const;
export type CrmStage = (typeof CRM_STAGES)[number];

export const CRM_STAGE_LABELS: Record<CrmStage, string> = {
  nueva: "Nueva", analizada: "Analizada", prioritaria: "Prioritaria", contactada: "Contactada",
  respondio: "Respondió", reunion: "Reunión", propuesta: "Propuesta", ganada: "Ganada", perdida: "Perdida",
};

export const SERVICES = [
  "chatbot_whatsapp", "reservas_online", "crm_seguimiento", "automatizacion_leads", "gestion_resenas",
  "voz_ia_llamadas", "optimizacion_web", "reactivacion_leads", "atencion_cliente_ia", "otros",
] as const;
export type Service = (typeof SERVICES)[number];

export const SERVICE_LABELS: Record<Service, string> = {
  chatbot_whatsapp: "Chatbot / WhatsApp automatizado",
  reservas_online: "Sistema de reservas online",
  crm_seguimiento: "CRM y seguimiento automático",
  automatizacion_leads: "Captación y cualificación automática de leads",
  gestion_resenas: "Gestión y respuesta de reseñas",
  voz_ia_llamadas: "Agente de voz IA / gestión de llamadas",
  optimizacion_web: "Optimización web y formularios",
  reactivacion_leads: "Reactivación de leads antiguos",
  atencion_cliente_ia: "Atención al cliente con IA",
  otros: "Otros",
};

export type Confidence = "baja" | "media" | "alta";
export type Impact = "bajo" | "medio" | "alto";

/** Datos de un negocio tal como los devuelve un proveedor de descubrimiento. */
export interface DiscoveredBusiness {
  source: "google_places" | "openstreetmap";
  sourceId: string;
  sourceUrl?: string;
  name: string;
  category?: string;
  address?: string;
  city?: string;
  lat?: number;
  lng?: number;
  phone?: string;
  email?: string;
  website?: string;
  rating?: number;
  reviewCount?: number;
  openingHours?: string[] | string;
  socials?: Record<string, string>;
  businessStatus?: string;
  /** Campos que el proveedor no entregó (para no confundir "no existe" con "no consultado"). */
  missingFields?: string[];
  raw?: unknown;
}

export interface DiscoveryRequest { niche: string; location: string; limit: number }
export interface DiscoveryResult { businesses: DiscoveredBusiness[]; provider: string; notes: string[] }

export interface DiscoveryProvider {
  name: "google" | "osm";
  discover(req: DiscoveryRequest): Promise<DiscoveryResult>;
}

/** Señales extraídas de la web (hechos observables, sin interpretación). */
export interface WebsiteSignals {
  url: string;
  finalUrl?: string;
  reachable: boolean;
  status?: number;
  error?: string;
  /** Estado HTTP si la web respondió pero bloqueó/rechazó al analizador (403, 429, 5xx...). */
  blockedStatus?: number;
  https: boolean;
  loadMs?: number;
  htmlBytes?: number;
  title?: string;
  metaDescription?: string;
  h1?: string[];
  hasViewport: boolean;
  emails: string[];
  phones: string[];
  whatsapp: { present: boolean; links: string[] };
  socials: Record<string, string>;
  forms: { count: number; fields: string[]; hasMessageField: boolean; hasPhoneField: boolean; onlyEmailOrSearch: boolean };
  booking: { present: boolean; providers: string[]; evidence: string[] };
  chat: { present: boolean; providers: string[] };
  ctas: string[];
  tracking: { analytics: boolean; metaPixel: boolean; gtm: boolean; crmOrMarketing: string[] };
  structuredData: boolean;
  imagesWithoutAlt: number;
  imagesTotal: number;
  scriptCount: number;
  pagesFetched: string[];
  textLength: number;
  pagespeed?: { performance?: number; lcpMs?: number; cls?: number; fetchedAt: string; strategy: "mobile" } | null;
  fetchedAt: string;
}

export interface OpportunityDraft {
  type: string;
  title: string;
  problem: string;
  evidence: string[];
  consequence: string;
  solution: string;
  service: Service;
  impact: Impact;
  severity: 1 | 2 | 3 | 4 | 5;
  confidence: Confidence;
}

export interface ScoreComponent {
  key: string;
  label: string;
  /** Peso relativo (suma 100). */
  weight: number;
  /** Valor normalizado 0-100 del factor. */
  value: number;
  /** Aportación a la nota final. */
  points: number;
  explanation: string;
}

export interface ScoreResult {
  total: number;
  /** 0-100: cuánta información hay detrás de la nota. */
  confidence: number;
  label: "Muy alta" | "Alta" | "Media" | "Baja";
  components: ScoreComponent[];
  disclaimer: string;
}
