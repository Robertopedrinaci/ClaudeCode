import { config } from "../config";
import { fetchRetry, sleep } from "../http";
import type { DiscoveredBusiness, DiscoveryProvider, DiscoveryRequest, DiscoveryResult } from "../types";

/** Nicho (palabras clave ES/EN) -> filtros de etiquetas OSM. Si no hay coincidencia se usa búsqueda de texto en Nominatim. */
const NICHE_TAGS: Array<{ words: string[]; tags: string[] }> = [
  { words: ["dentista", "dental", "clinica dental", "clínica dental", "odontolog", "dentist"], tags: ['"amenity"="dentist"', '"healthcare"="dentist"'] },
  { words: ["veterinari", "vet"], tags: ['"amenity"="veterinary"'] },
  { words: ["fisioterap", "physio"], tags: ['"healthcare"="physiotherapist"'] },
  { words: ["psicolog", "psychol"], tags: ['"healthcare"="psychotherapist"', '"healthcare:speciality"="psychiatry"'] },
  { words: ["clinica", "clínica", "medic", "doctor"], tags: ['"amenity"="clinic"', '"amenity"="doctors"', '"healthcare"="doctor"'] },
  { words: ["farmacia", "pharmacy"], tags: ['"amenity"="pharmacy"'] },
  { words: ["optica", "óptica", "optician"], tags: ['"shop"="optician"'] },
  { words: ["restaurante", "restaurant"], tags: ['"amenity"="restaurant"'] },
  { words: ["bar", "cafeteria", "cafetería", "cafe"], tags: ['"amenity"="cafe"', '"amenity"="bar"'] },
  { words: ["hotel", "hostal", "alojamiento"], tags: ['"tourism"="hotel"', '"tourism"="hostel"', '"tourism"="guest_house"'] },
  { words: ["peluquer", "barber", "hairdress"], tags: ['"shop"="hairdresser"', '"shop"="barber"'] },
  { words: ["estetica", "estética", "belleza", "beauty", "spa"], tags: ['"shop"="beauty"', '"leisure"="spa"'] },
  { words: ["gimnasio", "gym", "fitness"], tags: ['"leisure"="fitness_centre"'] },
  { words: ["abogad", "lawyer", "despacho juridico", "bufete"], tags: ['"office"="lawyer"'] },
  { words: ["gestor", "asesor", "contab", "accountant"], tags: ['"office"="accountant"', '"office"="tax_advisor"'] },
  { words: ["inmobiliaria", "real estate"], tags: ['"office"="estate_agent"'] },
  { words: ["seguros", "insurance"], tags: ['"office"="insurance"'] },
  { words: ["taller", "mecanic", "mecánic", "car repair"], tags: ['"shop"="car_repair"'] },
  { words: ["autoescuela", "driving school"], tags: ['"amenity"="driving_school"'] },
  { words: ["academia", "escuela", "school", "formacion", "formación"], tags: ['"amenity"="language_school"', '"amenity"="school"', '"amenity"="training"'] },
  { words: ["arquitect", "architect"], tags: ['"office"="architect"'] },
  { words: ["fotograf"], tags: ['"shop"="photo"', '"craft"="photographer"'] },
  { words: ["floristeria", "floristería", "florist"], tags: ['"shop"="florist"'] },
  { words: ["panaderia", "panadería", "bakery"], tags: ['"shop"="bakery"'] },
  { words: ["reforma", "construccion", "construcción", "contractor"], tags: ['"craft"="builder"', '"office"="construction_company"', '"craft"="carpenter"'] },
];

const norm = (s: string) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
export function tagsForNiche(niche: string): string[] | null {
  const n = norm(niche);
  for (const e of NICHE_TAGS) if (e.words.some((w) => n.includes(norm(w)))) return e.tags;
  return null;
}

type OsmTags = Record<string, string>;
interface OverpassEl { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: OsmTags }

const clean = (u?: string) => (u ? u.trim() : undefined);
function normalizeWebsite(u?: string) {
  const v = clean(u);
  if (!v) return undefined;
  return /^https?:\/\//i.test(v) ? v : `https://${v}`;
}

export function mapOsmTags(type: string, id: number, tags: OsmTags, lat: number | undefined, lng: number | undefined, fallbackCity: string): DiscoveredBusiness | null {
  const name = tags.name?.trim();
  if (!name) return null;
  const addr = [tags["addr:street"] && `${tags["addr:street"]}${tags["addr:housenumber"] ? " " + tags["addr:housenumber"] : ""}`, tags["addr:postcode"], tags["addr:city"]].filter(Boolean).join(", ");
  const socials: Record<string, string> = {};
  for (const k of ["facebook", "instagram", "twitter", "youtube", "linkedin", "tiktok"]) {
    const v = tags[`contact:${k}`] || tags[k];
    if (v) socials[k] = v.startsWith("http") ? v : k === "facebook" ? `https://facebook.com/${v}` : k === "instagram" ? `https://instagram.com/${v.replace(/^@/, "")}` : v;
  }
  const website = normalizeWebsite(tags.website || tags["contact:website"] || tags.url);
  const phone = clean(tags.phone || tags["contact:phone"] || tags["contact:mobile"]);
  const missing: string[] = ["rating", "reviewCount"]; // OSM no tiene reseñas
  if (!website) missing.push("website");
  if (!phone) missing.push("phone");
  if (!tags.opening_hours) missing.push("openingHours");
  return {
    source: "openstreetmap", sourceId: `${type}/${id}`, sourceUrl: `https://www.openstreetmap.org/${type}/${id}`,
    name, category: tags.amenity || tags.shop || tags.office || tags.healthcare || tags.craft || tags.tourism || tags.leisure,
    address: addr || undefined, city: tags["addr:city"] || fallbackCity, lat, lng, phone,
    email: clean(tags.email || tags["contact:email"]), website, openingHours: tags.opening_hours, socials, missingFields: missing,
  };
}

export const osmProvider: DiscoveryProvider = {
  name: "osm",
  async discover(req: DiscoveryRequest): Promise<DiscoveryResult> {
    const headers = { "User-Agent": config.userAgent, "Accept-Language": "es", Accept: "application/json" };
    const notes = ["Fuente: OpenStreetMap (sin reseñas ni valoraciones). La cobertura de teléfonos y webs depende de los voluntarios del mapa; configura GOOGLE_PLACES_API_KEY para mayor cobertura."];
    // 1) Geocodificar la ubicación (Nominatim, máx. 1 req/s).
    const geoRes = await fetchRetry(`${config.nominatimUrl}/search?format=jsonv2&limit=1&q=${encodeURIComponent(req.location)}`, { headers });
    if (!geoRes.ok) throw new Error(`Nominatim ${geoRes.status}`);
    const geo = (await geoRes.json()) as Array<{ boundingbox: string[]; display_name: string }>;
    if (!geo.length) throw new Error(`No se pudo localizar la ubicación "${req.location}"`);
    const [south, north, west, east] = geo[0].boundingbox.map(Number);
    const city = req.location.split(",")[0].trim();
    const tags = tagsForNiche(req.niche);
    const found: DiscoveredBusiness[] = [];

    let useText = !tags;
    if (tags) {
      try {
        const bbox = `${south},${west},${north},${east}`;
        const q = `[out:json][timeout:40];(${tags.map((t) => `nwr[${t}](${bbox});`).join("")});out center tags 400;`;
        const res = await fetchRetry(config.overpassUrl, {
          method: "POST", headers: { ...headers, "Content-Type": "application/x-www-form-urlencoded" },
          body: `data=${encodeURIComponent(q)}`, timeoutMs: 60000,
        }, 2);
        if (!res.ok) throw new Error(`Overpass ${res.status}`);
        const data = (await res.json()) as { elements: OverpassEl[] };
        for (const el of data.elements) {
          const b = mapOsmTags(el.type, el.id, el.tags ?? {}, el.lat ?? el.center?.lat, el.lon ?? el.center?.lon, city);
          if (b) found.push(b);
        }
      } catch (e) {
        notes.push(`Overpass no disponible (${(e as Error).message}); se usó la búsqueda de texto de Nominatim.`);
        useText = true;
      }
    }
    if (useText) {
      if (!tags) notes.push(`Nicho "${req.niche}" sin etiquetas OSM conocidas: se usó búsqueda de texto de Nominatim (máx. 40 resultados).`);
      await sleep(1100);
      const singular = req.niche.split(/\s+/).map((w) => w.replace(/(ales|ores)$/i, (m) => m.slice(0, -2)).replace(/(?<=[aeiou][a-z]{2,})s$/i, "")).join(" ");
      const variants = [...new Set([req.niche, singular, tags ? tags[0].split("=")[1].replace(/"/g, "") : ""].filter(Boolean))];
      const data: Array<{ osm_type: string; osm_id: number; lat: string; lon: string; name?: string; extratags?: OsmTags; address?: OsmTags }> = [];
      const seenIds = new Set<string>();
      for (const v of variants) {
        if (data.length >= 40) break;
        const url = `${config.nominatimUrl}/search?format=jsonv2&limit=40&extratags=1&addressdetails=1&bounded=1&viewbox=${west},${north},${east},${south}&q=${encodeURIComponent(v)}`;
        const res = await fetchRetry(url, { headers });
        if (!res.ok) throw new Error(`Nominatim ${res.status}`);
        for (const r of (await res.json()) as typeof data) { const k = `${r.osm_type}${r.osm_id}`; if (!seenIds.has(k)) { seenIds.add(k); data.push(r); } }
        await sleep(1100);
      }
      for (const r of data) {
        const t: OsmTags = { ...(r.extratags ?? {}), name: r.name ?? "" };
        if (r.address) { t["addr:street"] = r.address.road ?? ""; t["addr:housenumber"] = r.address.house_number ?? ""; t["addr:postcode"] = r.address.postcode ?? ""; t["addr:city"] = r.address.city ?? r.address.town ?? r.address.village ?? ""; }
        const b = mapOsmTags(r.osm_type, r.osm_id, t, Number(r.lat), Number(r.lon), city);
        if (b) found.push(b);
      }
    }
    // Priorizar fichas más completas (web y teléfono), sin duplicar por nombre+posición.
    const seen = new Set<string>();
    const hostOf = (w?: string) => { try { return w ? new URL(w).hostname.replace(/^www\./, "") : ""; } catch { return ""; } };
    const core = (n: string) => norm(n).replace(/\b(s\.?l\.?p?\.?|s\.?a\.?|s\.?l\.?u\.?|c\.?b\.?)\b/g, "").replace(/[^a-z0-9]/g, "");
    const unique = found.filter((b) => {
      const keys = [`n:${core(b.name)}|${b.lat?.toFixed(3)},${b.lng?.toFixed(3)}`, ...(hostOf(b.website) ? [`h:${hostOf(b.website)}`] : [])];
      if (keys.some((k) => seen.has(k))) return false;
      keys.forEach((k) => seen.add(k)); return true;
    });
    unique.sort((a, b) => Number(!!b.website) * 2 + Number(!!b.phone) - (Number(!!a.website) * 2 + Number(!!a.phone)));
    if (unique.length < req.limit) notes.push(`OpenStreetMap devolvió ${unique.length} negocios (se pidieron ${req.limit}).`);
    return { businesses: unique.slice(0, req.limit), provider: "osm", notes };
  },
};
