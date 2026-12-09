import { ok, wrap } from "@/lib/api";
import { integrationStatus } from "@/lib/config";

export const GET = wrap(async () => {
  const s = integrationStatus();
  return ok({
    providers: { googlePlaces: s.googlePlaces, openStreetMap: s.openStreetMap, anthropic: s.anthropic, pagespeed: s.pagespeed },
    activeDiscoveryProvider: s.activeDiscoveryProvider, analysisEngine: s.analysisEngine,
  });
});
