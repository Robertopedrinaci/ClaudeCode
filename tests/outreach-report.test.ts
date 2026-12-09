import { describe, expect, it } from "vitest";
import * as repo from "@/lib/db/repo";
import { detectOpportunities } from "@/lib/analysis/rules";
import { computeScore } from "@/lib/scoring/score";
import { parsePage } from "@/lib/enrichment/website";
import { generateOutreach } from "@/lib/outreach";
import { numbersGrounded } from "@/lib/outreach/llm";
import { buildReport } from "@/lib/report/build";
import { renderReportPdf } from "@/lib/report/pdf";
import { BARE_HTML } from "./fixtures";
import type { WebsiteSignals } from "@/lib/types";

function seed() {
  const sid = repo.createSearch("clínicas dentales", "Madrid", 5).id;
  const { id } = repo.upsertDiscovered({ source: "google_places", sourceId: "o1", name: "Clínica Ñandú", category: "Clínica dental", city: "Madrid", rating: 4.8, reviewCount: 212, phone: "+34 911 222 333", website: "https://x.example" }, "clínicas dentales", sid, 1);
  const s = parsePage(BARE_HTML, "https://x.example/").signals;
  const signals = { ...s, url: "https://x.example/", reachable: true, https: true, pagesFetched: [], textLength: 20, fetchedAt: new Date().toISOString() } as WebsiteSignals;
  const c = repo.getCompany(id)!;
  const opps = detectOpportunities({ company: c, signals });
  const snap = repo.saveSnapshot(id, signals, "");
  repo.saveAnalysis({ companyId: id, snapshotId: snap, engine: "rules", summary: "Clínica con buena reputación y una web mínima que no facilita el contacto.", assessment: {}, score: computeScore({ company: c, signals, opportunities: opps, engine: "rules" }), opportunities: opps });
  return id;
}

describe("mensajes personalizados", () => {
  it("genera 3 canales con motor de reglas, basados en hechos y persistidos", async () => {
    const id = seed();
    const r = await generateOutreach(id);
    expect(r.engine).toBe("rules");
    expect(r.items.map((m) => m.channel).sort()).toEqual(["email", "linkedin", "whatsapp"]);
    const li = r.items.find((m) => m.channel === "linkedin")!;
    expect(li.body.length).toBeLessThanOrEqual(300);
    const email = r.items.find((m) => m.channel === "email")!;
    expect(email.body).toContain("Clínica Ñandú");
    expect(email.body).toContain("212");
    expect(email.subject).toBeTruthy();
    expect(repo.listMessages(id).length).toBe(3);
  });
  it("rechaza cifras no presentes en los datos", () => {
    expect(numbersGrounded("tenéis 212 reseñas", '{"n":212}')).toBe(true);
    expect(numbersGrounded("tenéis 500 reseñas", '{"n":212}')).toBe(false);
  });
  it("edita y borra mensajes", async () => {
    const id = seed2();
    const [m] = (await generateOutreach(id, { channels: ["whatsapp"] })).items;
    expect(repo.updateMessage(m.id, { body: "Editado a mano" })).toBe(true);
    expect(repo.listMessages(id)[0].engine).toMatch(/editado/);
    expect(repo.deleteMessage(m.id)).toBe(true);
  });
});
function seed2() { const id = seed(); return id; }

describe("informe comercial", () => {
  it("construye, persiste y renderiza un PDF válido", async () => {
    const id = seed();
    const content = buildReport(id);
    expect(content.findings.length).toBeGreaterThan(0);
    expect(content.recommendations.length).toBeGreaterThan(0);
    const rid = repo.saveReport({ companyId: id, title: "Informe", content });
    const stored = repo.getReport(rid)!;
    const pdf = await renderReportPdf(stored.content);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.length).toBeGreaterThan(3000);
    if (process.env.DUMP_PDF) (await import("node:fs")).writeFileSync(process.env.DUMP_PDF, pdf);
    if (process.env.DUMP_MSG) console.log((await generateOutreach(id)).items.map((m) => `${m.channel}: ${m.subject ?? ""}\n${m.body}`).join("\n---\n"));
  });
});
