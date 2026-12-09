import { SERVICE_LABELS, CRM_STAGE_LABELS, type Service, type CrmStage } from "../types";
export const serviceLabel = (s?: string | null) => (s && SERVICE_LABELS[s as Service]) || s || "—";
export const stageLabel = (s?: string | null) => (s && CRM_STAGE_LABELS[s as CrmStage]) || s || "—";
export const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleString("es-ES", { dateStyle: "medium", timeStyle: "short" }) : "—");
export const host = (u?: string | null) => { if (!u) return ""; try { return new URL(u.startsWith("http") ? u : `https://${u}`).host.replace(/^www\./, ""); } catch { return u; } };
