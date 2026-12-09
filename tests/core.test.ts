import { describe, expect, it } from "vitest";
import http from "node:http";
import { parsePage, inspectWebsite } from "@/lib/enrichment/website";
import { detectOpportunities } from "@/lib/analysis/rules";
import { computeScore } from "@/lib/scoring/score";
import { getDb } from "@/lib/db/client";
import * as repo from "@/lib/db/repo";
import { mapOsmTags, tagsForNiche } from "@/lib/discovery/osm";
import { mapGooglePlace } from "@/lib/discovery/google";
import { analyzeCompany } from "@/lib/analysis";
import { BARE_HTML, BASIC_HTML } from "./fixtures";
import type { DiscoveredBusiness, WebsiteSignals } from "@/lib/types";

const biz = (o: Partial<DiscoveredBusiness> = {}): DiscoveredBusiness => ({ source: "google_places", sourceId: "p1", name: "Clínica Test", category: "Clínica dental", city: "Madrid", rating: 4.8, reviewCount: 120, phone: "+34 911 222 333", website: "http://127.0.0.1:0", ...o });

describe("parser web", () => {
  it("extrae email, whatsapp, redes, formulario, GTM y CTA", () => {
    const { signals: s } = parsePage(BASIC_HTML, "https://clinicatest.example.es/");
    expect(s.emails).toContain("info@clinicatest.example.es");
    expect(s.whatsapp.present).toBe(true);
    expect(s.socials.instagram).toContain("instagram.com/clinicatest");
    expect(s.forms.count).toBe(1);
    expect(s.forms.hasPhoneField && s.forms.hasMessageField).toBe(true);
    expect(s.tracking.gtm).toBe(true);
    expect(s.booking.present).toBe(true);
    expect(s.imagesWithoutAlt).toBe(1);
    expect(s.hasViewport).toBe(false);
  });
  it("web mínima: sin señales", () => {
    const { signals: s } = parsePage(BARE_HTML, "https://x.example/");
    expect(s.whatsapp.present).toBe(false);
    expect(s.forms.count).toBe(0);
    expect(s.phones.length).toBe(1);
  });
});

describe("proveedores de descubrimiento", () => {
  it("mapea Google Places", () => {
    const b = mapGooglePlace({ id: "abc", displayName: { text: "X" }, formattedAddress: "Calle 1", userRatingCount: 10, rating: 4.2, websiteUri: "https://x.es" }, { niche: "dentistas", location: "Madrid, España", limit: 5 });
    expect(b).toMatchObject({ sourceId: "abc", name: "X", city: "Madrid", reviewCount: 10 });
    expect(b.missingFields).toContain("phone");
  });
  it("mapea OSM y marca campos que la fuente no tiene", () => {
    const b = mapOsmTags("node", 1, { name: "Dental X", amenity: "dentist", website: "dentalx.es", phone: "+34 91 000", "contact:instagram": "dentalx" }, 40, -3, "Madrid")!;
    expect(b.website).toBe("https://dentalx.es");
    expect(b.socials?.instagram).toContain("instagram.com/dentalx");
    expect(b.missingFields).toContain("rating");
    expect(mapOsmTags("node", 2, {}, 0, 0, "x")).toBeNull();
  });
  it("mapea nichos a etiquetas OSM", () => {
    expect(tagsForNiche("Clínicas dentales")).toBeTruthy();
    expect(tagsForNiche("zzz inventado")).toBeNull();
  });
});

describe("oportunidades y scoring", () => {
  const sigBare = parsePage(BARE_HTML, "https://x.example/").signals;
  const signals = { ...sigBare, url: "https://x.example/", reachable: true, https: true, pagesFetched: ["https://x.example/"], textLength: 20, fetchedAt: "now" } as WebsiteSignals;
  it("detecta oportunidades justificadas con evidencia", () => {
    const sid = repo.createSearch("clínicas dentales", "Madrid", 5).id;
    const { id } = repo.upsertDiscovered(biz(), "clínicas dentales", sid, 1);
    const c = repo.getCompany(id)!;
    const opps = detectOpportunities({ company: c, signals });
    const types = opps.map((o) => o.type);
    expect(types).toEqual(expect.arrayContaining(["web_no_movil", "sin_whatsapp", "sin_reservas_online", "sin_formulario", "solo_telefono"]));
    for (const o of opps) expect(o.evidence.length).toBeGreaterThan(0);
    const score = computeScore({ company: c, signals, opportunities: opps, engine: "rules" });
    expect(score.total).toBeGreaterThan(40);
    expect(score.components.reduce((a, x) => a + x.weight, 0)).toBe(100);
    expect(score.disclaimer).toMatch(/heurística/);
  });
  it("sin web = oportunidad sin_web y sin inventar análisis de la web", () => {
    const sid = repo.createSearch("x", "y", 1).id;
    const { id } = repo.upsertDiscovered(biz({ sourceId: "p2", website: undefined, name: "Sin Web SL" }), "x", sid, 1);
    const opps = detectOpportunities({ company: repo.getCompany(id)!, signals: null });
    expect(opps.map((o) => o.type)).toEqual(["sin_web"]);
  });
});

describe("persistencia y CRM", () => {
  it("upsert deduplica y conserva el CRM", () => {
    const sid = repo.createSearch("n", "l", 1).id;
    const a = repo.upsertDiscovered(biz({ sourceId: "dup" }), "n", sid, 1);
    repo.updateCrm(a.id, { stage: "prioritaria", owner: "Ana", nextAction: "Llamar", followUpDate: "2026-12-20" });
    const b = repo.upsertDiscovered(biz({ sourceId: "dup", rating: 4.9 }), "n", sid, 1);
    expect(b.id).toBe(a.id); expect(b.created).toBe(false);
    const c = repo.getCompany(a.id)!;
    expect(c).toMatchObject({ crmStage: "prioritaria", crmOwner: "Ana", rating: 4.9 });
    expect(() => repo.updateCrm(a.id, { stage: "inventado" })).toThrow();
  });
  it("filtros y borrado", () => {
    const r = repo.listCompanies({ stage: "prioritaria", minRating: 4.5 });
    expect(r.total).toBeGreaterThan(0);
    repo.deleteCompany(r.items[0].id);
    expect(repo.getCompany(r.items[0].id)).toBeNull();
    expect(getDb().prepare("select count(*) n from notes").get()).toBeTruthy();
  });
});

describe("pipeline extremo a extremo con web local", () => {
  it("descarga, analiza, puntúa y persiste", async () => {
    const server = http.createServer((req, res) => {
      res.setHeader("content-type", "text/html");
      res.end(req.url === "/contacto" ? `<html><body><a href="mailto:hola@local.test">m</a></body></html>` : BASIC_HTML.replace("/contacto", "/contacto"));
    });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    const port = (server.address() as any).port;
    const sid = repo.createSearch("clínica", "Madrid", 1).id;
    const { id } = repo.upsertDiscovered(biz({ sourceId: "e2e", name: "Local E2E", website: `http://127.0.0.1:${port}/` }), "clínica", sid, 1);
    const r = await analyzeCompany(id);
    server.close();
    expect(r.engine).toBe("rules");
    const a = repo.latestAnalysis(id)!;
    expect(a.score?.total).toBeGreaterThanOrEqual(0);
    expect(a.opportunities.length).toBeGreaterThan(0);
    const c = repo.getCompany(id)!;
    expect(c.crmStage).toBe("analizada");
    expect(c.email).toBe("info@clinicatest.example.es");
    expect(repo.dashboardStats().totals.analyzed).toBeGreaterThan(0);
    const s = await inspectWebsite("http://127.0.0.1:1/");
    expect(s.signals.reachable).toBe(false);
  });
});

describe("páginas intermedias y buscadores", () => {
  const serve = async (body: string, status = 200) => {
    const server = http.createServer((_, res) => { res.statusCode = status; res.setHeader("content-type", "text/html"); res.end(body); });
    await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
    return { server, url: `http://127.0.0.1:${(server.address() as any).port}/` };
  };
  it("no analiza una página anti-bot o de mantenimiento como si fuera la web real", async () => {
    const { server, url } = await serve(`<html><head><title>Un momento…</title></head><body><p>Verificando</p></body></html>`);
    const r = await inspectWebsite(url);
    server.close();
    expect(r.signals.reachable).toBe(false);
    expect(r.signals.error).toMatch(/intermedia/);
  });
  it("un 403 por https no cuenta como web sin HTTPS", async () => {
    const { server, url } = await serve("forbidden", 403);
    const r = await inspectWebsite(url);
    server.close();
    expect(r.signals.reachable).toBe(false);
    expect(r.signals.blockedStatus).toBe(403);
  });
  it("ignora buscadores internos como formularios de captación", () => {
    const p = parsePage(`<html><body><form action="/"><input name="termino"><button>Ir</button></form></body></html>`, "https://x.test/");
    expect(p.signals.forms.count).toBe(0);
  });
});
