import { config, resolveProviderName } from "../config";
import type { DiscoveryProvider, DiscoveryRequest, DiscoveryResult } from "../types";
import { googleProvider } from "./google";
import { osmProvider } from "./osm";

export function getProvider(): DiscoveryProvider {
  return resolveProviderName() === "google" ? googleProvider : osmProvider;
}

/** Descubre negocios. Si Google falla (cuota, clave inválida) cae a OSM e informa en notes. */
export async function discover(req: DiscoveryRequest): Promise<DiscoveryResult> {
  const provider = getProvider();
  try {
    return await provider.discover(req);
  } catch (e) {
    if (provider.name === "google" && config.discoveryProvider === "auto") {
      const r = await osmProvider.discover(req);
      r.notes.unshift(`Google Places falló (${(e as Error).message}); se usó OpenStreetMap.`);
      return r;
    }
    throw e;
  }
}
