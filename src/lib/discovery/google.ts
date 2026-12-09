import { config } from "../config";
import { fetchWithTimeout } from "../http";
import type { DiscoveredBusiness, DiscoveryProvider, DiscoveryRequest, DiscoveryResult } from "../types";

const ENDPOINT = "https://places.googleapis.com/v1/places:searchText";
const FIELD_MASK = [
  "places.id", "places.displayName", "places.formattedAddress", "places.location", "places.nationalPhoneNumber",
  "places.internationalPhoneNumber", "places.websiteUri", "places.rating", "places.userRatingCount",
  "places.regularOpeningHours.weekdayDescriptions", "places.primaryTypeDisplayName", "places.googleMapsUri",
  "places.businessStatus", "nextPageToken",
].join(",");

interface GPlace {
  id: string; displayName?: { text: string }; formattedAddress?: string; location?: { latitude: number; longitude: number };
  nationalPhoneNumber?: string; internationalPhoneNumber?: string; websiteUri?: string; rating?: number; userRatingCount?: number;
  regularOpeningHours?: { weekdayDescriptions?: string[] }; primaryTypeDisplayName?: { text: string }; googleMapsUri?: string; businessStatus?: string;
}

export function mapGooglePlace(p: GPlace, req: DiscoveryRequest): DiscoveredBusiness {
  const missing: string[] = [];
  if (!p.websiteUri) missing.push("website");
  if (!p.nationalPhoneNumber && !p.internationalPhoneNumber) missing.push("phone");
  if (p.rating == null) missing.push("rating");
  return {
    source: "google_places", sourceId: p.id, sourceUrl: p.googleMapsUri,
    name: p.displayName?.text ?? "(sin nombre)", category: p.primaryTypeDisplayName?.text,
    address: p.formattedAddress, city: req.location.split(",")[0].trim(),
    lat: p.location?.latitude, lng: p.location?.longitude,
    phone: p.internationalPhoneNumber ?? p.nationalPhoneNumber, website: p.websiteUri,
    rating: p.rating, reviewCount: p.userRatingCount, openingHours: p.regularOpeningHours?.weekdayDescriptions,
    businessStatus: p.businessStatus, missingFields: missing,
  };
}

export const googleProvider: DiscoveryProvider = {
  name: "google",
  async discover(req: DiscoveryRequest): Promise<DiscoveryResult> {
    if (!config.googleKey) throw new Error("Falta GOOGLE_PLACES_API_KEY");
    const out: DiscoveredBusiness[] = [];
    const notes: string[] = [];
    let pageToken: string | undefined;
    // Text Search devuelve como máximo 20 por página y 60 en total.
    const cap = Math.min(req.limit, 60);
    while (out.length < cap) {
      const body: Record<string, unknown> = {
        textQuery: `${req.niche} en ${req.location}`, languageCode: "es", pageSize: Math.min(20, cap - out.length),
      };
      if (pageToken) body.pageToken = pageToken;
      const res = await fetchWithTimeout(ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": config.googleKey, "X-Goog-FieldMask": FIELD_MASK },
        body: JSON.stringify(body),
      });
      if (!res.ok) throw new Error(`Google Places ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const data = (await res.json()) as { places?: GPlace[]; nextPageToken?: string };
      for (const p of data.places ?? []) if (p.businessStatus !== "CLOSED_PERMANENTLY") out.push(mapGooglePlace(p, req));
      pageToken = data.nextPageToken;
      if (!pageToken || !data.places?.length) break;
    }
    if (req.limit > 60) notes.push("Google Places Text Search limita a 60 resultados por consulta.");
    return { businesses: out.slice(0, cap), provider: "google", notes };
  },
};
