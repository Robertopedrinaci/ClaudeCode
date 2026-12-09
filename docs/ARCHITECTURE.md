# Prospect Intelligence — Arquitectura y contratos

Stack: Next.js 16 (App Router) + TypeScript, SQLite (`better-sqlite3`, fichero `DATABASE_PATH`, WAL), zod, cheerio, SDK de Anthropic. Sin claves la app funciona con OpenStreetMap y el motor de reglas.

## Propiedad de carpetas
- Núcleo: `src/lib/**` (salvo `src/lib/ui`), `src/app/api/**`, `docs/`, `tests/`, `scripts/`.
- Interfaz: `src/app/(ui)/**`, `src/components/**`, `src/lib/ui/**`.
- Mensajes/informe/CRM: construir sobre `src/lib/db/repo.ts` (`saveMessage`, `saveReport`, `updateCrm`, `addNote`) en módulos nuevos (`src/lib/messages/`, `src/lib/reports/`).

## Flujo
`POST /api/searches` → `pipeline/run-search` (segundo plano) → `discovery` (Google Places o OSM) → `upsertDiscovered` (deduplica, conserva CRM) → por empresa (concurrencia `ANALYSIS_CONCURRENCY`): `enrichment/website` (señales de la web) → `analysis` (reglas + Claude opcional) → `scoring` → `saveAnalysis` (análisis, oportunidades, nota, estado `analizada`).
Las búsquedas se ejecutan en el proceso Node; si se reinicia, las `running` pasan a `failed` al listar.

## Modelo de datos (`src/lib/db/migrations.ts`)
`searches`, `companies` (datos de fuente + CRM + resumen de score), `search_results`, `website_snapshots` (señales JSON), `analyses` (versionadas; la última manda), `opportunities` (ligadas a un análisis), `messages`, `reports`, `notes`, `activities`. Migraciones secuenciales vía `PRAGMA user_version`; añade al final del array, no edites las existentes.
`companies.provenance`/`source_fetched_at`/`missing_fields` registran de dónde y cuándo viene cada dato (los ToS de Google exigen refrescar; `place_id` = `source_id`). Borrar una empresa (`DELETE`) elimina todo lo asociado.

## Tipos clave (`src/lib/types.ts`)
Estados CRM: `nueva, analizada, prioritaria, contactada, respondio, reunion, propuesta, ganada, perdida` (`CRM_STAGES`, `CRM_STAGE_LABELS`). Servicios: `SERVICES`/`SERVICE_LABELS`. `OpportunityDraft`: type, title, problem, evidence[], consequence, solution, service, impact (bajo|medio|alto), severity 1-5, confidence (baja|media|alta). `ScoreResult`: total 0-100, confidence 0-100, label, components[{key,label,weight,value,points,explanation}], disclaimer. `WebsiteSignals`: hechos observados de la web.

## API (JSON; errores `{error, details?}`)
| Método y ruta | Descripción |
|---|---|
| `GET /api/status` | `{providers:{googlePlaces,openStreetMap,anthropic,pagespeed:{configured,envVar}}, activeDiscoveryProvider, analysisEngine}` |
| `POST /api/searches` `{niche, location, count(1-60, def. 20)}` | 202 con la búsqueda; corre en segundo plano |
| `GET /api/searches` | `{items:[{id,niche,location,requestedCount,status(pending|running|completed|failed),provider,found,analyzed,notes[],error,createdAt,finishedAt}]}` |
| `GET /api/searches/:id` | la búsqueda + `companies[]` (formato lista) |
| `GET /api/companies` | `{items,total,page,pageSize}`. Filtros: `q,niche,location,minScore,maxScore,minOpportunities,maxOpportunities,problem(type),service,stage,owner,minRating,maxRating,minReviews,maxReviews,hasWebsite,searchId`; `sort=score|name|rating|reviews|opportunities|updated|followUp`, `order`, `page`, `pageSize(≤200)` |
| `GET /api/companies/:id` | detalle: lista + `summary, assessment, scoreResult, opportunities[], socials, openingHours, provenance, missingFields, sourceUrl, notes[], messages[], reports[], activity[]` |
| `DELETE /api/companies/:id` | borra la empresa y todo lo asociado |
| `PATCH /api/companies/:id/crm` `{stage?, owner?, nextAction?, followUpDate?(YYYY-MM-DD)}` | actualiza CRM y registra actividad |
| `GET/POST /api/companies/:id/notes` `{body, author?}` | notas |
| `POST /api/companies/:id/analyze` | re-analiza (síncrono, 3-40 s) |
| `GET/POST /api/companies/:id/messages` `{channel(email|linkedin|whatsapp), subject?, body, opportunityIds?, engine?}` | persistencia de mensajes |
| `GET/POST /api/companies/:id/reports` `{title, content, analysisId?, filePath?}` | persistencia de informes |
| `POST /api/companies/:id/messages/generate` `{channels?, opportunityIds?}` | Genera y guarda mensajes (email/LinkedIn/WhatsApp) desde las evidencias del análisis. Con `ANTHROPIC_API_KEY` usa Claude (se rechazan cifras ausentes de los datos); si no, plantillas por tipo de oportunidad. `engine` = `llm:<modelo>` o `rules` (+`+editado`). 409 si no está analizada. Respuesta `{items, engine, warning}` |
| `PATCH/DELETE /api/messages/:id` | Editar (`subject?`, `body?`) o borrar un mensaje |
| `POST /api/companies/:id/reports/generate` | Crea y guarda un informe estructurado (`src/lib/report/build.ts`, solo datos del análisis, sin cifras nuevas) |
| `GET/DELETE /api/reports/:id` · `GET /api/reports/:id/pdf` | Informe guardado · PDF A4 renderizado con pdfkit desde el contenido guardado |
| `GET /api/stats` | `{companies,analyzed,priority(score≥60),searches,scoreDistribution[{bucket,from,count}],topProblems[{type,label,count}],topServices[{service,count,avgSeverity}],pipeline[{stage,count}],topProspects,followUpsDue,recent[{at,text,companyId,type}]}` |
| `GET /api/activity?limit=` | actividad reciente |

Elemento de lista de empresa: `id,name,niche,category,city,address,phone,email,website,rating,reviewCount,score,scoreConfidence,opportunityCount,topService,stage,owner,nextAction,followUpDate,source,lastAnalyzedAt,updatedAt`.

## Descubrimiento
`DISCOVERY_PROVIDER=auto|google|osm`. Google Places (New) Text Search con field mask (máx. 60 por consulta). OSM: Nominatim geocodifica; Overpass por etiquetas si el nicho está en el mapa (`discovery/osm.ts`), con caída a búsqueda de texto de Nominatim si Overpass falla (1 req/s, `NOMINATIM_USER_AGENT` propio). OSM no aporta reseñas/valoración: `missingFields` lo refleja y el score lo trata como dato desconocido, no como cero.

## Análisis y honestidad de los datos
- `analysis/rules.ts`: oportunidades deterministas con evidencia verificable. La ausencia de una señal en la web es un indicio: confianza `media`/`baja`. Nunca se afirma lo que no se puede ver desde fuera (p. ej. si responden reseñas o llamadas).
- `analysis/llm.ts`: con `ANTHROPIC_API_KEY`, Claude recibe los hechos + candidatas y devuelve resumen, valoración y oportunidades (validadas con zod; se exige evidencia). Si falla, se usa el motor de reglas y queda en `warnings`. `analyses.engine` indica `llm` o `rules`; la UI debe mostrarlo.
- Scoring (`scoring/score.ts`): 6 factores con pesos fijos (severidad 30, cantidad 15, tamaño/actividad 20, margen digital 15, potencial sector 10, contacto 10) y `explanation` por factor. Es heurístico y así se declara (`disclaimer`); la `confidence` indica cuánta información real hay.
- Una web no descargable genera una oportunidad de confianza baja, porque puede ser un fallo de red del analizador.

## Pruebas
`npm test` (vitest: parser, proveedores, reglas, scoring, repositorio y pipeline contra un servidor HTTP local; los HTML de `tests/fixtures.ts` son sintéticos, solo para tests). `npm run search -- "clínicas dentales" "Madrid" 10` ejecuta una búsqueda real; en entornos con proxy usar `NODE_USE_ENV_PROXY=1`.

## Pendiente / extensiones
Mensajes personalizados, informe PDF y CRM avanzado (otros hilos) sobre `messages`/`reports`. Hunter (emails) no implementado. Para Postgres: sustituir `db/client.ts` y SQL de `repo.ts` (único módulo con SQL).


## Mensajes, informe y CRM
Variables: `OUTREACH_SENDER_NAME`, `OUTREACH_SENDER_COMPANY` (firma de mensajes e informe; sin ellas el mensaje lleva `[Tu nombre]`). Se descarta `sin_https` como gancho de mensaje por posibles falsos positivos con webs que bloquean al analizador. UI: `src/components/workflow/*` en la ficha de empresa. El CRM usa `PATCH /api/companies/:id/crm` y notas.
