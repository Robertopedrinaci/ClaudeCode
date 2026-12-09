export const config = {
  databasePath: process.env.DATABASE_PATH || "./data/prospect.db",
  googleKey: process.env.GOOGLE_PLACES_API_KEY || "",
  discoveryProvider: (process.env.DISCOVERY_PROVIDER || "auto") as "auto" | "google" | "osm",
  userAgent: process.env.NOMINATIM_USER_AGENT || "ProspectIntelligence/0.1 (self-hosted)",
  overpassUrl: process.env.OVERPASS_URL || "https://overpass-api.de/api/interpreter",
  nominatimUrl: process.env.NOMINATIM_URL || "https://nominatim.openstreetmap.org",
  anthropicKey: process.env.ANTHROPIC_API_KEY || "",
  anthropicModel: process.env.ANTHROPIC_MODEL || "claude-sonnet-5-5",
  pagespeedKey: process.env.PAGESPEED_API_KEY || "",
  concurrency: Number(process.env.ANALYSIS_CONCURRENCY || 3),
  fetchTimeoutMs: Number(process.env.FETCH_TIMEOUT_MS || 12000),
};

/** Estado de integraciones, para que la UI indique qué falta configurar. */
export function integrationStatus() {
  return {
    googlePlaces: { configured: !!config.googleKey, envVar: "GOOGLE_PLACES_API_KEY" },
    openStreetMap: { configured: true, envVar: null },
    anthropic: { configured: !!config.anthropicKey, envVar: "ANTHROPIC_API_KEY" },
    pagespeed: { configured: !!config.pagespeedKey, envVar: "PAGESPEED_API_KEY" },
    activeDiscoveryProvider: resolveProviderName(),
    analysisEngine: config.anthropicKey ? "llm" : "rules",
  };
}

export function resolveProviderName(): "google" | "osm" {
  if (config.discoveryProvider === "google") return "google";
  if (config.discoveryProvider === "osm") return "osm";
  return config.googleKey ? "google" : "osm";
}
