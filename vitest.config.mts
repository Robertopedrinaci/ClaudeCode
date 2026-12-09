import { defineConfig } from "vitest/config";
import path from "node:path";
export default defineConfig({
  resolve: { alias: { "@": path.resolve(__dirname, "src") } },
  test: { environment: "node", env: { DATABASE_PATH: ":memory:", ANTHROPIC_API_KEY: "", GOOGLE_PLACES_API_KEY: "", PAGESPEED_API_KEY: "" } },
});
