import type { CompanyRow } from "../db/repo";
import { getCompany, latestSnapshot, saveAnalysis, saveSnapshot, updateCompanySocials } from "../db/repo";
import { inspectWebsite } from "../enrichment/website";
import { computeScore } from "../scoring/score";
import type { OpportunityDraft, WebsiteSignals } from "../types";
import { analyzeWithLlm, llmEnabled, llmToDrafts } from "./llm";
import { detectOpportunities } from "./rules";

function rulesSummary(c: CompanyRow, s: WebsiteSignals | null, opps: OpportunityDraft[]) {
  const parts: string[] = [];
  parts.push(`${c.name}${c.category ? ` (${c.category})` : ""}${c.city ? ` en ${c.city}` : ""}.`);
  if (c.rating != null) parts.push(`Valoración ${c.rating.toFixed(1)}/5 con ${c.reviewCount ?? 0} reseñas.`);
  if (!c.website) parts.push("No se ha identificado página web.");
  else if (s && !s.reachable) parts.push(`La web (${c.website}) no pudo analizarse: ${s.error}.`);
  else if (s) {
    const has = [s.whatsapp.present && "WhatsApp", s.booking.present && "reserva online", s.chat.present && "chat", s.forms.count > 0 && "formulario"].filter(Boolean);
    parts.push(`La web ${has.length ? `incluye ${has.join(", ")}` : "no muestra WhatsApp, reserva online, chat ni formulario"}.`);
  }
  const top = [...opps].sort((a, b) => b.severity - a.severity).slice(0, 3);
  parts.push(top.length ? `Principales oportunidades: ${top.map((o) => o.title.toLowerCase()).join("; ")}.` : "No se detectaron oportunidades con evidencia suficiente.");
  return parts.join(" ");
}

function rulesAssessment(c: CompanyRow, s: WebsiteSignals | null) {
  return {
    webQuality: s?.reachable
      ? { rating: s.hasViewport && s.https && (s.loadMs ?? 0) < 4000 ? "correcta" : "mejorable", notes: `Viewport ${s.hasViewport ? "sí" : "no"}, HTTPS ${s.https ? "sí" : "no"}, descarga ${s.loadMs ?? "?"} ms.` }
      : { rating: "deficiente", notes: c.website ? "No se pudo analizar la web." : "Sin web." },
    leadCapture: s ? `Formularios: ${s.forms.count}; WhatsApp: ${s.whatsapp.present ? "sí" : "no"}; reserva online: ${s.booking.present ? "sí" : "no"}; chat: ${s.chat.present ? "sí" : "no"}.` : "Sin web: no hay captación propia.",
    reputation: c.rating != null ? `${c.rating.toFixed(1)}/5 con ${c.reviewCount ?? 0} reseñas.` : "La fuente no aporta reseñas.",
    digitalPresence: s ? `Redes enlazadas: ${Object.keys({ ...c.socials, ...s.socials }).join(", ") || "ninguna"}.` : "Sin web identificada.",
  };
}

export async function analyzeCompany(companyId: string, opts: { refreshWebsite?: boolean } = {}): Promise<{ analysisId: string; engine: "llm" | "rules"; warnings: string[] }> {
  const warnings: string[] = [];
  const c0 = getCompany(companyId);
  if (!c0) throw new Error("Empresa no encontrada");

  let signals: WebsiteSignals | null = null; let text = ""; let snapshotId: string | null = null;
  const prev = latestSnapshot(companyId);
  if (c0.website) {
    if (prev?.signals && opts.refreshWebsite === false) { signals = prev.signals; text = prev.textExcerpt; snapshotId = prev.id; }
    else {
      const r = await inspectWebsite(c0.website);
      signals = r.signals; text = r.text; snapshotId = saveSnapshot(companyId, signals, text);
      if (!signals.reachable) warnings.push(`Web no accesible: ${signals.error}`);
    }
    if (signals?.reachable) updateCompanySocials(companyId, { ...c0.socials, ...signals.socials }, signals.emails[0]);
  }
  const company = getCompany(companyId)!;
  const candidates = detectOpportunities({ company, signals });

  let engine: "llm" | "rules" = "rules"; let model: string | null = null;
  let opps = candidates; let summary = ""; let assessment: unknown = rulesAssessment(company, signals);
  if (llmEnabled()) {
    try {
      const { result, model: m } = await analyzeWithLlm({ company, signals, textExcerpt: text, candidates });
      const drafts = llmToDrafts(result);
      engine = "llm"; model = m; opps = drafts; summary = result.summary; assessment = result.assessment;
    } catch (e) {
      warnings.push(`Análisis con IA falló, se usó el motor de reglas: ${(e as Error).message}`);
    }
  }
  if (!summary) summary = rulesSummary(company, signals, opps);
  const score = computeScore({ company, signals, opportunities: opps, engine });
  const analysisId = saveAnalysis({ companyId, snapshotId, engine, model, summary, assessment, score, opportunities: opps });
  return { analysisId, engine, warnings };
}
