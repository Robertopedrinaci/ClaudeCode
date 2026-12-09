import PDFDocument from "pdfkit";
import type { ReportContent } from "./build";

const INK = "#111111", MUTED = "#6b7280", LINE = "#e5e7eb", ACCENT = "#1d4ed8";
const fmt = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { day: "numeric", month: "long", year: "numeric" });
const ASCII_FIX = (s: string) => s.replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/→/g, "->").replace(/[^\x00-ÿ€–—•…]/g, "");

/** Renderiza el informe a PDF (A4, Helvetica estándar; admite acentos/ñ del español). */
export function renderReportPdf(r: ReportContent): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margins: { top: 64, bottom: 64, left: 56, right: 56 }, bufferPages: true, info: { Title: `Informe comercial - ${r.company.name}`, Author: r.preparedBy.company || r.preparedBy.name || "Prospect Intelligence" } });
    const chunks: Buffer[] = [];
    doc.on("data", (c) => chunks.push(c)); doc.on("end", () => resolve(Buffer.concat(chunks))); doc.on("error", reject);
    const W = doc.page.width - 112;
    const T = (s: string) => ASCII_FIX(s);
    const ensure = (h: number) => { if (doc.y + h > doc.page.height - 70) doc.addPage(); };
    const h2 = (t: string) => { ensure(110); doc.moveDown(1.2).font("Helvetica-Bold").fontSize(13).fillColor(INK).text(T(t)); doc.moveTo(56, doc.y + 3).lineTo(56 + W, doc.y + 3).strokeColor(LINE).lineWidth(1).stroke(); doc.moveDown(0.7); };
    const p = (t: string, o: { color?: string; size?: number; bold?: boolean } = {}) => doc.font(o.bold ? "Helvetica-Bold" : "Helvetica").fontSize(o.size ?? 10).fillColor(o.color ?? INK).text(T(t), { width: W, lineGap: 2 });
    const label = (t: string) => doc.font("Helvetica-Bold").fontSize(8).fillColor(MUTED).text(T(t.toUpperCase()), { width: W, characterSpacing: 0.6 });
    const bullets = (items: string[]) => items.forEach((i) => { ensure(24); doc.font("Helvetica").fontSize(10).fillColor(INK).text(`•  ${T(i)}`, { width: W, indent: 0, lineGap: 2 }); });

    // Portada compacta
    doc.rect(56, 56, 4, 46).fill(ACCENT);
    doc.font("Helvetica").fontSize(9).fillColor(MUTED).text("INFORME COMERCIAL", 70, 58, { characterSpacing: 1 });
    doc.font("Helvetica-Bold").fontSize(22).fillColor(INK).text(T(r.company.name), 70, 72, { width: W - 14 });
    doc.y = Math.max(doc.y, 110);
    doc.moveDown(0.3).font("Helvetica").fontSize(10).fillColor(MUTED).text(T([r.company.category, r.company.address].filter(Boolean).join(" · ")), 56, doc.y, { width: W });
    doc.text(T(`Fecha: ${fmt(r.generatedAt)}${r.preparedBy.company || r.preparedBy.name ? ` · Preparado por ${[r.preparedBy.name, r.preparedBy.company].filter(Boolean).join(", ")}` : ""}`), { width: W });

    h2("Resumen ejecutivo"); p(r.summary);
    h2("Situación actual"); bullets(r.situation);

    h2("Problemas y oportunidades detectados");
    if (!r.findings.length) p("El análisis no ha encontrado problemas que puedan justificarse con la información disponible.", { color: MUTED });
    r.findings.forEach((f, i) => {
      ensure(150);
      doc.moveDown(0.4).font("Helvetica-Bold").fontSize(11).fillColor(INK).text(T(`${i + 1}. ${f.title}`), { width: W });
      doc.font("Helvetica").fontSize(8.5).fillColor(ACCENT).text(T(`Impacto ${f.impact} · Confianza ${f.confidence} · ${f.serviceLabel}`), { width: W });
      doc.moveDown(0.3);
      label("Qué hemos detectado"); p(f.problem);
      doc.moveDown(0.3); label("Evidencia"); f.evidence.forEach((e) => p(`–  ${e}`, { color: "#374151", size: 9.5 }));
      doc.moveDown(0.3); label("Consecuencia potencial"); p(f.consequence);
      doc.moveDown(0.3); label("Solución propuesta"); p(f.solution);
      doc.moveDown(0.3); p(f.impactText, { color: MUTED, size: 9 });
    });

    h2("Recomendaciones: sistemas a implementar");
    r.recommendations.forEach((rec) => {
      ensure(70);
      doc.font("Helvetica-Bold").fontSize(10.5).fillColor(INK).text(T(rec.label), { width: W });
      if (rec.description) p(rec.description);
      p(`Responde a: ${rec.addresses.join("; ")}.`, { color: MUTED, size: 9 });
      doc.moveDown(0.6);
    });

    h2("Próximos pasos"); bullets(r.nextSteps);

    h2("Alcance y limitaciones");
    p(`Análisis realizado el ${fmt(r.method.analyzedAt)}${r.method.websiteCheckedAt ? ` (web revisada el ${fmt(r.method.websiteCheckedAt)})` : ""}. Fuente de los datos del negocio: ${r.method.source}. ${r.method.engine === "llm" ? `Interpretación asistida por IA (${r.method.model ?? "Claude"}).` : ""}`, { color: MUTED, size: 9 });
    doc.moveDown(0.3); r.method.limitations.forEach((l) => p(`–  ${l}`, { color: MUTED, size: 9 }));

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      doc.page.margins.bottom = 0;
      doc.font("Helvetica").fontSize(8).fillColor(MUTED).text(T(`Informe comercial · ${r.company.name}`), 56, doc.page.height - 44, { width: W - 60, lineBreak: false });
      doc.text(`${i + 1} / ${range.count}`, 56 + W - 50, doc.page.height - 44, { width: 50, align: "right", lineBreak: false });
    }
    doc.end();
  });
}
