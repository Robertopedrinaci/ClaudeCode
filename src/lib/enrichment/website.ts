import * as cheerio from "cheerio";
import { config } from "../config";
import { fetchWithTimeout } from "../http";
import type { WebsiteSignals } from "../types";

const UA = "Mozilla/5.0 (compatible; ProspectIntelligenceBot/0.1; analisis comercial de webs publicas)";
const MAX_BYTES = 1_500_000;

const SOCIAL_HOSTS: Record<string, RegExp> = {
  facebook: /(^|\.)facebook\.com$|(^|\.)fb\.com$/, instagram: /(^|\.)instagram\.com$/, linkedin: /(^|\.)linkedin\.com$/,
  twitter: /(^|\.)(twitter|x)\.com$/, youtube: /(^|\.)youtube\.com$|(^|\.)youtu\.be$/, tiktok: /(^|\.)tiktok\.com$/,
  pinterest: /(^|\.)pinterest\./, telegram: /(^|\.)t\.me$/,
};

const BOOKING: Array<[string, RegExp]> = [
  ["Calendly", /calendly\.com/i], ["Doctoralia", /doctoralia\./i], ["Treatwell", /treatwell\./i], ["SimplyBook", /simplybook\./i],
  ["Acuity", /acuityscheduling\.com|as\.me\//i], ["Booksy", /booksy\.com/i], ["Reservio", /reservio\./i], ["Cal.com", /cal\.com\//i],
  ["Setmore", /setmore\.com/i], ["TheFork", /thefork\.|eltenedor\./i], ["Booking.com", /booking\.com/i], ["Fresha", /fresha\.com/i],
  ["Cliniccloud/Gesden", /cliniccloud|gesden|dentalink|clinic-?cloud/i], ["Google Reserve", /reserve\.google\.com/i], ["Agendapro", /agendapro\./i],
  ["Miodottore/Top Doctors", /topdoctors\.|miodottore\./i], ["Quandoo", /quandoo\./i], ["CoverManager", /covermanager\./i],
];
const BOOKING_TEXT = /\b(reserva(r)? (online|tu|su|ya|cita|mesa)|pide(r)? cita|solicita(r)? cita|pedir cita|cita previa|book (now|online|an appointment)|reserve a table|agenda(r)? (tu )?(cita|visita))\b/i;

const CHAT: Array<[string, RegExp]> = [
  ["Tawk.to", /tawk\.to/i], ["Intercom", /intercom/i], ["Drift", /drift\.com|js\.driftt/i], ["Crisp", /crisp\.chat/i], ["Tidio", /tidio/i],
  ["Zendesk", /zopim|zendesk|zdassets/i], ["HubSpot Chat", /js\.usemessages\.com|hubspot.*conversations/i], ["LiveChat", /livechatinc/i],
  ["Freshchat", /freshchat|freshworks/i], ["ManyChat", /manychat/i], ["Landbot", /landbot/i], ["Botpress", /botpress/i], ["JivoChat", /jivosite|jivochat/i],
  ["Chatbot genérico", /chatbot|chat-widget|chat_widget/i], ["Messenger Chat Plugin", /customerchat|fb-customerchat/i], ["Smartsupp", /smartsupp/i],
];

const CRM_MKT: Array<[string, RegExp]> = [
  ["HubSpot", /hs-scripts|hsforms|hubspot/i], ["Mailchimp", /mailchimp|list-manage\.com/i], ["ActiveCampaign", /activecampaign/i],
  ["Brevo/Sendinblue", /sendinblue|brevo/i], ["Zoho", /zoho/i], ["Salesforce", /salesforce|pardot/i], ["Pipedrive", /pipedrive/i], ["Typeform", /typeform/i],
];

const CTA_RE = /(contact|llama|llámanos|reserva|cita|presupuesto|solicit|pide|escr[ií]be|whatsapp|book|call|quote|appointment|consulta|pedir|comprar|suscr|infórmate|información)/i;

const EMAIL_RE = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const BAD_EMAIL = /(\.(png|jpe?g|gif|webp|svg|css|js)$|^(example|test|sentry|wixpress|user|your|name|email)@|@(example|sentry|wixpress|domain|email)\.|u00|@(mi|tu|su)?(empresa|dominio|correo|negocio|web|sitio)\.[a-z]+$|^(tu|su|mi)?(nombre|correo|email|empresa)@|@(yourdomain|yourcompany|company|domain|email|tudominio|midominio)\.)/i;

function normUrl(u: string) { return /^https?:\/\//i.test(u) ? u : `https://${u}`; }

type FetchErr = { error: string; httpStatus?: number };
async function fetchHtml(url: string): Promise<{ html: string; status: number; finalUrl: string; ms: number; bytes: number } | FetchErr> {
  const t0 = Date.now();
  try {
    const res = await fetchWithTimeout(url, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml", "Accept-Language": "es,en;q=0.8" }, redirect: "follow" });
    const ct = res.headers.get("content-type") || "";
    if (!res.ok) return { error: `HTTP ${res.status}`, httpStatus: res.status };
    if (ct && !/html|xml/i.test(ct)) return { error: `Contenido no HTML (${ct})` };
    const buf = Buffer.from(await res.arrayBuffer());
    return { html: buf.subarray(0, MAX_BYTES).toString("utf8"), status: res.status, finalUrl: res.url || url, ms: Date.now() - t0, bytes: buf.length };
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    return { error: err.name === "AbortError" ? "Timeout al cargar la web" : `${err.message}${err.cause?.code ? ` (${err.cause.code})` : ""}` };
  }
}

export interface PageParse {
  signals: Pick<WebsiteSignals, "emails" | "phones" | "whatsapp" | "socials" | "forms" | "booking" | "chat" | "ctas" | "tracking" | "structuredData" | "imagesWithoutAlt" | "imagesTotal" | "scriptCount" | "hasViewport" | "title" | "metaDescription" | "h1">;
  text: string;
  internalLinks: string[];
}

export function parsePage(html: string, baseUrl: string): PageParse {
  const $ = cheerio.load(html);
  const host = (() => { try { return new URL(baseUrl).hostname.replace(/^www\./, ""); } catch { return ""; } })();
  const rawHtml = html;

  // Enlaces
  const emails = new Set<string>(); const phones = new Set<string>(); const waLinks = new Set<string>();
  const socials: Record<string, string> = {}; const internal = new Set<string>();
  $("a[href]").each((_, el) => {
    const href = ($(el).attr("href") || "").trim();
    if (/^mailto:/i.test(href)) { const m = href.slice(7).split("?")[0].trim().toLowerCase(); if (m && !BAD_EMAIL.test(m)) emails.add(m); return; }
    if (/^tel:/i.test(href)) { phones.add(decodeURIComponent(href.slice(4)).trim()); return; }
    if (/wa\.me|api\.whatsapp\.com|web\.whatsapp\.com|whatsapp:\/\//i.test(href)) { waLinks.add(href); return; }
    try {
      const u = new URL(href, baseUrl);
      const h = u.hostname.replace(/^www\./, "");
      for (const [name, re] of Object.entries(SOCIAL_HOSTS)) {
        if (re.test(h) && !socials[name] && u.pathname.length > 1 && !/\/(sharer|share|intent|plugins|dialog)/i.test(u.pathname)) socials[name] = u.toString();
      }
      if (h === host && /^https?:$/.test(u.protocol)) internal.add(u.origin + u.pathname);
    } catch { /* href inválido */ }
  });
  (rawHtml.match(EMAIL_RE) ?? []).forEach((m) => { const e = m.toLowerCase(); if (!BAD_EMAIL.test(e)) emails.add(e); });
  const bodyText = $("body").clone().find("script,style,noscript,svg,iframe").remove().end().text().replace(/\s+/g, " ").trim();
  if (/whatsapp/i.test(bodyText) && waLinks.size === 0 && /whatsapp.{0,40}\+?\d[\d\s]{7,}/i.test(bodyText)) waLinks.add("(número de WhatsApp en texto)");

  // Formularios
  let forms = 0; const fields = new Set<string>(); let hasMsg = false; let hasPhone = false; let onlyEmailOrSearch = true;
  $("form").each((_, f) => {
    const $f = $(f);
    const role = ($f.attr("role") || "") + ($f.attr("class") || "") + ($f.attr("id") || "") + ($f.attr("action") || "");
    if (/search|buscar|login|signin|cart|carrito|woocommerce-ordering/i.test(role) || $f.find("input[type=search]").length) return;
    const names: string[] = [];
    $f.find("input,textarea,select").each((__, i) => {
      const type = ($(i).attr("type") || i.tagName).toLowerCase();
      if (["hidden", "submit", "button", "checkbox", "radio", "image"].includes(type)) return;
      const n = ($(i).attr("name") || $(i).attr("placeholder") || $(i).attr("id") || type).toLowerCase();
      names.push(n); fields.add(n);
      if (i.tagName === "textarea" || /mensaje|message|consulta|comentario|comment/.test(n)) hasMsg = true;
      if (/tel|phone|movil|móvil|telefono|teléfono/.test(n) || type === "tel") hasPhone = true;
    });
    // Buscadores internos con nombres de campo propios (q, s, termino, query...): no son formularios de captación.
    if (names.length > 0 && names.every((n) => /^(q|s|k|term|termino|término|query|search|buscar|busqueda|búsqueda|keyword|keywords|texto)$/.test(n))) { names.forEach((n) => fields.delete(n)); return; }
    forms++;
    if (names.length > 1 || names.some((n) => !/email|correo|mail/.test(n))) onlyEmailOrSearch = false;
  });
  if (forms === 0) onlyEmailOrSearch = false;
  // Formularios incrustados (Typeform, HubSpot, Jotform...)
  const embeddedForm = /hsforms|typeform\.com|jotform|forms\.gle|wufoo|formspree|tally\.so|cognito/i.test(rawHtml);
  if (embeddedForm && forms === 0) forms = 1;

  // Reservas
  const bookingProviders = BOOKING.filter(([, re]) => re.test(rawHtml)).map(([n]) => n);
  const bookingEvidence: string[] = [];
  const bookText = bodyText.match(BOOKING_TEXT)?.[0];
  if (bookText) bookingEvidence.push(`Texto: "${bookText}"`);
  $("a,button").each((_, el) => { const t = $(el).text().trim(); if (t && t.length < 50 && BOOKING_TEXT.test(t) && bookingEvidence.length < 4) bookingEvidence.push(`Botón/enlace: "${t}"`); });
  bookingProviders.forEach((p) => bookingEvidence.push(`Integración detectada: ${p}`));

  const chatProviders = CHAT.filter(([, re]) => re.test(rawHtml)).map(([n]) => n).filter((n) => n !== "Chatbot genérico" || true);
  const crm = CRM_MKT.filter(([, re]) => re.test(rawHtml)).map(([n]) => n);

  // CTAs
  const ctas = new Set<string>();
  $("a,button").each((_, el) => { const t = $(el).text().replace(/\s+/g, " ").trim(); if (t && t.length >= 3 && t.length <= 45 && CTA_RE.test(t) && ctas.size < 12) ctas.add(t); });

  let imgNoAlt = 0; let imgTotal = 0;
  $("img").each((_, el) => { imgTotal++; const alt = $(el).attr("alt"); if (alt === undefined || alt.trim() === "") imgNoAlt++; });

  return {
    signals: {
      title: $("title").first().text().trim() || undefined,
      metaDescription: $('meta[name="description"]').attr("content")?.trim() || undefined,
      h1: $("h1").map((_, e) => $(e).text().replace(/\s+/g, " ").trim()).get().filter(Boolean).slice(0, 3),
      hasViewport: $('meta[name="viewport"]').length > 0,
      emails: [...emails].slice(0, 6), phones: [...phones].slice(0, 5),
      whatsapp: { present: waLinks.size > 0, links: [...waLinks].slice(0, 3) },
      socials,
      forms: { count: forms, fields: [...fields].slice(0, 15), hasMessageField: hasMsg, hasPhoneField: hasPhone, onlyEmailOrSearch },
      booking: { present: bookingProviders.length > 0 || bookingEvidence.length > 0, providers: bookingProviders, evidence: bookingEvidence.slice(0, 5) },
      chat: { present: chatProviders.length > 0, providers: chatProviders },
      ctas: [...ctas],
      tracking: {
        analytics: /google-analytics\.com|gtag\(|googletagmanager\.com\/gtag|G-[A-Z0-9]{6,}|UA-\d+/i.test(rawHtml),
        metaPixel: /connect\.facebook\.net.*fbevents|fbq\(/i.test(rawHtml),
        gtm: /googletagmanager\.com\/gtm\.js|GTM-[A-Z0-9]+/i.test(rawHtml),
        crmOrMarketing: crm,
      },
      structuredData: $('script[type="application/ld+json"]').length > 0,
      imagesWithoutAlt: imgNoAlt, imagesTotal: imgTotal, scriptCount: $("script[src]").length,
    },
    text: bodyText,
    internalLinks: [...internal],
  };
}

const CONTACT_PATH = /(contact|contacto|cita|reserva|presupuesto|about|nosotros|quienes|equipo|servicios|tratamientos)/i;

function merge(a: PageParse["signals"], b: PageParse["signals"]): PageParse["signals"] {
  const uniq = <T,>(x: T[], y: T[]) => [...new Set([...x, ...y])];
  return {
    ...a,
    emails: uniq(a.emails, b.emails).slice(0, 6), phones: uniq(a.phones, b.phones).slice(0, 5),
    whatsapp: { present: a.whatsapp.present || b.whatsapp.present, links: uniq(a.whatsapp.links, b.whatsapp.links).slice(0, 3) },
    socials: { ...b.socials, ...a.socials },
    forms: { count: a.forms.count + b.forms.count, fields: uniq(a.forms.fields, b.forms.fields).slice(0, 15), hasMessageField: a.forms.hasMessageField || b.forms.hasMessageField, hasPhoneField: a.forms.hasPhoneField || b.forms.hasPhoneField, onlyEmailOrSearch: a.forms.count + b.forms.count > 0 && a.forms.onlyEmailOrSearch && (b.forms.count === 0 || b.forms.onlyEmailOrSearch) },
    booking: { present: a.booking.present || b.booking.present, providers: uniq(a.booking.providers, b.booking.providers), evidence: uniq(a.booking.evidence, b.booking.evidence).slice(0, 6) },
    chat: { present: a.chat.present || b.chat.present, providers: uniq(a.chat.providers, b.chat.providers) },
    ctas: uniq(a.ctas, b.ctas).slice(0, 14),
    tracking: { analytics: a.tracking.analytics || b.tracking.analytics, metaPixel: a.tracking.metaPixel || b.tracking.metaPixel, gtm: a.tracking.gtm || b.tracking.gtm, crmOrMarketing: uniq(a.tracking.crmOrMarketing, b.tracking.crmOrMarketing) },
    structuredData: a.structuredData || b.structuredData,
  };
}

export async function fetchPageSpeed(url: string): Promise<WebsiteSignals["pagespeed"]> {
  try {
    const key = config.pagespeedKey ? `&key=${config.pagespeedKey}` : "";
    const res = await fetchWithTimeout(`https://www.googleapis.com/pagespeedonline/v5/runPagespeed?url=${encodeURIComponent(url)}&strategy=mobile&category=performance${key}`, { timeoutMs: 60000 });
    if (!res.ok) return null;
    const d = (await res.json()) as any;
    const a = d.lighthouseResult?.audits;
    return {
      performance: d.lighthouseResult?.categories?.performance?.score != null ? Math.round(d.lighthouseResult.categories.performance.score * 100) : undefined,
      lcpMs: a?.["largest-contentful-paint"]?.numericValue ? Math.round(a["largest-contentful-paint"].numericValue) : undefined,
      cls: a?.["cumulative-layout-shift"]?.numericValue,
      fetchedAt: new Date().toISOString(), strategy: "mobile",
    };
  } catch { return null; }
}

/** Descarga la home (y hasta 2 páginas de contacto/reservas) y extrae señales observables. */
export async function inspectWebsite(website: string, opts: { pageSpeed?: boolean } = {}): Promise<{ signals: WebsiteSignals; text: string }> {
  const url = normUrl(website);
  const base: WebsiteSignals = {
    url, reachable: false, https: url.startsWith("https://"), hasViewport: false, emails: [], phones: [], whatsapp: { present: false, links: [] },
    socials: {}, forms: { count: 0, fields: [], hasMessageField: false, hasPhoneField: false, onlyEmailOrSearch: false },
    booking: { present: false, providers: [], evidence: [] }, chat: { present: false, providers: [] }, ctas: [],
    tracking: { analytics: false, metaPixel: false, gtm: false, crmOrMarketing: [] }, structuredData: false,
    imagesWithoutAlt: 0, imagesTotal: 0, scriptCount: 0, pagesFetched: [], textLength: 0, fetchedAt: new Date().toISOString(),
  };
  let page = await fetchHtml(url);
  // Si https responde con un estado HTTP (403 anti-bot, 5xx...) el sitio SÍ sirve https: no es un problema de certificado/https.
  let httpsServed = !("error" in page) || page.httpStatus !== undefined;
  if ("error" in page && url.startsWith("https://")) {
    const http = await fetchHtml(url.replace("https://", "http://"));
    if (!("error" in http)) page = http;
  }
  // Dominio inexistente o sin conexión: probar la variante con/sin www antes de darlo por caído.
  if ("error" in page && page.httpStatus === undefined) {
    const u = new URL(url);
    const alt = new URL(url); alt.hostname = u.hostname.startsWith("www.") ? u.hostname.slice(4) : `www.${u.hostname}`;
    const retry = await fetchHtml(alt.toString());
    if (!("error" in retry)) { page = retry; httpsServed = retry.finalUrl.startsWith("https://"); }
  }
  if ("error" in page) return { signals: { ...base, https: httpsServed || base.https && page.httpStatus !== undefined, error: page.error, blockedStatus: page.httpStatus }, text: "" };

  const home = parsePage(page.html, page.finalUrl);
  // Páginas intermedias (anti-bot, mantenimiento, dominio aparcado) o contenido casi vacío (web renderizada con JS):
  // no son la web real, así que no se deben extraer "carencias" de ellas.
  const INTERSTITIAL = /un momento|just a moment|attention required|verifying you are human|verificando|access denied|acceso denegado|captcha|checking your browser|ddos|403 forbidden|mantenimiento|maintenance|en construcci[oó]n|under construction|coming soon|pr[oó]ximamente|domain (is )?(for sale|parked)|dominio (en venta|aparcado)|suspended|cuenta suspendida/i;
  const headTxt = `${home.signals.title ?? ""} ${home.signals.h1?.join(" ") ?? ""}`;
  const challengeRaw = page.html.length < 5000 && /sgcaptcha|captcha|cf-chl|challenge-platform|cf-browser-verification|_Incapsula_|akamai|px-captcha/i.test(page.html);
  const interstitial = challengeRaw ? "desafío anti-bot (captcha)" : home.text.length < 1500 && INTERSTITIAL.test(headTxt) ? headTxt.trim().slice(0, 80) : null;
  const tooLittle = home.text.length < 150 && home.internalLinks.length < 3 && home.signals.emails.length === 0 && home.signals.phones.length === 0 && home.signals.forms.count === 0;
  if (interstitial || tooLittle) {
    const why = interstitial ? `Página intermedia en lugar de la web real ("${interstitial}"): bloqueo anti-bot, mantenimiento o dominio aparcado.` : `La home devuelve solo ${home.text.length} caracteres de texto: probablemente se renderiza con JavaScript o está protegida, y no se puede analizar su contenido.`;
    return { signals: { ...base, https: page.finalUrl.startsWith("https://") || httpsServed, status: page.status, finalUrl: page.finalUrl, loadMs: page.ms, error: why, blockedStatus: page.status, title: home.signals.title }, text: "" };
  }
  let signals = { ...base, ...home.signals, reachable: true, status: page.status, finalUrl: page.finalUrl, https: page.finalUrl.startsWith("https://") || httpsServed, loadMs: page.ms, htmlBytes: page.bytes, pagesFetched: [page.finalUrl] };
  let text = home.text;

  const extras = home.internalLinks.filter((l) => CONTACT_PATH.test(new URL(l).pathname) && l !== page.finalUrl).slice(0, 2);
  for (const link of extras) {
    const p = await fetchHtml(link);
    if ("error" in p) continue;
    const parsed = parsePage(p.html, p.finalUrl);
    signals = { ...signals, ...merge(signals, parsed.signals), pagesFetched: [...signals.pagesFetched, p.finalUrl] };
    text += "\n" + parsed.text;
  }
  signals.textLength = text.length;
  if (opts.pageSpeed !== false && config.pagespeedKey) signals.pagespeed = await fetchPageSpeed(page.finalUrl);
  return { signals, text: text.slice(0, 6000) };
}
