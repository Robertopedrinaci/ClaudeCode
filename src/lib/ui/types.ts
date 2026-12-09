// Tipos de respuesta de la API consumidos por la interfaz.
// PROVISIONAL: alinear con docs/ARCHITECTURE.md del núcleo cuando esté publicado.
import type { CrmStage, Service, Confidence, Impact, ScoreResult } from "../types";
export type { CrmStage, Service, Confidence, Impact, ScoreResult };

export interface CompanyRow {
  id: number;
  name: string;
  niche?: string | null;
  city?: string | null;
  address?: string | null;
  website?: string | null;
  phone?: string | null;
  email?: string | null;
  rating?: number | null;
  reviewCount?: number | null;
  score?: number | null;
  opportunityCount?: number;
  topService?: Service | null;
  stage: CrmStage;
  analyzedAt?: string | null;
}
export interface CompanyList { items: CompanyRow[]; total: number; page: number; pageSize: number }

export interface OpportunityView {
  id: number; type: string; title: string; problem: string; evidence: string[]; consequence: string;
  solution: string; service: Service; impact: Impact; severity: number; confidence: Confidence;
}
export interface CompanyDetail extends CompanyRow {
  openingHours?: string[] | string | null;
  socials?: Record<string, string>;
  source?: string; sourceUrl?: string | null;
  missingFields?: string[];
  summary?: string | null;
  signals?: Record<string, unknown> | null;
  opportunities: OpportunityView[];
  scoreResult?: ScoreResult | null;
  crm?: { stage: CrmStage; owner?: string | null; nextAction?: string | null; followUpAt?: string | null };
  notes?: { id: number; body: string; createdAt: string }[];
  messages?: unknown[];
  reports?: unknown[];
}

export interface Stats {
  companies: number; analyzed: number; priority: number;
  scoreDistribution: { bucket: string; count: number }[];
  topProblems: { type: string; label?: string; count: number }[];
  topServices: { service: Service; count: number }[];
  pipeline: { stage: CrmStage; count: number }[];
  recent: { at: string; text: string; companyId?: number }[];
}
export interface SearchRow { id: number; niche: string; location: string; limit: number; status: string; found?: number; analyzed?: number; createdAt: string; error?: string | null; notes?: string[] }
export interface ApiStatus { providers?: Record<string, { configured: boolean; envVar?: string; note?: string }>; [k: string]: unknown }
