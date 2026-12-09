/* Uso: npm run search -- "clínicas dentales" "Madrid" 10  — ejecuta una búsqueda real de extremo a extremo desde la terminal. */
import { createSearch, getSearch, listCompanies } from "../src/lib/db/repo";
import { startSearch } from "../src/lib/pipeline/run-search";
import { integrationStatus } from "../src/lib/config";

const [niche, location, count = "10"] = process.argv.slice(2);
if (!niche || !location) { console.error('Uso: npm run search -- "<nicho>" "<ubicación>" [n]'); process.exit(1); }
console.log("Integraciones:", JSON.stringify(integrationStatus()));
async function main() {
const s = createSearch(niche, location, Number(count));
await startSearch(s.id);
const done = getSearch(s.id)!;
console.log(`Estado: ${done.status} · proveedor: ${done.provider} · encontradas ${done.foundCount} · analizadas ${done.analyzedCount}`);
if (done.error) console.error("Error:", done.error);
done.notes.forEach((n) => console.log(" -", n));
for (const c of listCompanies({ searchId: s.id, pageSize: 50 }).items) console.log(`${String(c.score ?? "-").padStart(3)}  ${c.name} · ${c.website ?? "sin web"} · ${c.opportunityCount} oportunidades`);
}
main().catch((e) => { console.error(e); process.exit(1); });
