// Tipos de respuesta de la API consumidos por la interfaz.
// PROVISIONAL: alinear con docs/ARCHITECTURE.md del núcleo cuando esté publicado.
import type { CrmStage, Service, Confidence, Impact, ScoreResult } from "../types";
export type { CrmStage, Service, Confidence, Impact, ScoreResult };

export interface CompanyRow {
  id: string;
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
  lastAnalyzedAt?: string | null;
  owner?: string | null; nextAction?: string | null; followUpDate?: string | null;
}
export interface CompanyList { items: CompanyRow[]; total: number; page: number; pageSize: number }

export interface OpportunityView {
  id: string; type: string; title: string; problem: string; evidence: string[]; consequence: string;
  solution: string; service: Service; impact: Impact; severity: number; confidence: Confidence;
}
export interface CompanyDetail extends CompanyRow {
  openingHours?: string[] | string | null;
  socials?: Record<string, string>;
  source?: string; sourceUrl?: string | null;
  missingFields?: string[];
  summary?: string | null;
  assessment?: Record<string, unknown> | null;
  analysisEngine?: string | null; analysisModel?: string | null; analyzedAt?: string | null;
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
  scoreDistribution: { bucket: string; from?: number; count: number }[];
  topProblems: { type: string; label?: string; count: number }[];
  topServices: { service: Service; count: number; avgSeverity?: number }[];
  pipeline: { stage: CrmStage; count: number }[];
  recent: { at: string; text: string; companyId?: string }[];
}
export interface SearchRow { id: string; niche: string; location: string; requestedCount: number; provider?: string | null; status: string; found?: number; analyzed?: number; createdAt: string; error?: string | null; notes?: string[] }
export interface ApiStatus { providers?: Record<string, { configured: boolean; envVar?: string | null }>; activeDiscoveryProvider?: string; analysisEngine?: string }
