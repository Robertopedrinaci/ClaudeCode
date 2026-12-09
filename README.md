# Prospect Intelligence

Inteligencia comercial para una consultora de IA y automatización: introduces un nicho y una ubicación, el sistema encuentra negocios reales, revisa su web, detecta oportunidades justificadas con evidencia, las puntúa y te ayuda a contactarlas (mensajes, informe PDF y CRM) desde un único panel.

Arquitectura, modelo de datos y contratos de API: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Arranque

Requisitos: Node.js 20 o superior.

```bash
cp .env.example .env     # opcional: la app arranca sin ninguna clave
npm install
npm run dev              # http://localhost:3000
```

Producción: `npm run build && npm start`. Comprobaciones: `npm run typecheck` y `npm test`.
Búsqueda desde terminal: `npm run search -- "clínicas dentales" "Madrid" 10`.

Todo se guarda en SQLite (`data/prospect.db`, ruta configurable): empresas, análisis, estados CRM, notas, mensajes e informes persisten entre reinicios. Para empezar de cero, borra ese fichero.

## Uso

1. **Búsquedas**: nicho, ubicación y número de empresas. Se descubren, se enriquecen (web, contacto, redes) y se analizan en segundo plano.
2. **Empresas**: tabla con filtros por nombre, nicho, ubicación, puntuación, nº de oportunidades, problema, servicio, estado CRM, valoración y reseñas.
3. **Ficha**: resumen, oportunidades (problema, evidencia, consecuencia, solución, impacto, confianza), desglose de la puntuación, mensajes (email, LinkedIn, WhatsApp), informe PDF y CRM (estado, responsable, próxima acción, seguimiento, notas).
4. **Panel**: totales, distribución de puntuaciones, problemas habituales, servicios con más oportunidad, pipeline y actividad reciente.

## Variables de entorno

Ninguna es obligatoria. Sin claves la app usa OpenStreetMap para descubrir, un motor de reglas para analizar y plantillas con datos reales para los mensajes; cada resultado indica qué motor lo generó.

| Variable | Para qué sirve | Sin ella |
|---|---|---|
| `GOOGLE_PLACES_API_KEY` | Google Places (New): web, teléfono, valoración, reseñas y horarios fiables | Se usa OpenStreetMap: sin reseñas ni valoración y con menos webs y teléfonos |
| `ANTHROPIC_API_KEY` (`ANTHROPIC_MODEL`) | Claude interpreta la evidencia y redacta oportunidades y mensajes | Motor de reglas y plantillas |
| `PAGESPEED_API_KEY` | Activa la medición de velocidad móvil con PageSpeed Insights (clave gratuita) | No se mide la velocidad con PageSpeed; solo el tiempo de descarga |
| `HUNTER_API_KEY` | Reservada para emails; no implementada | — |
| `DATABASE_PATH` | Ruta del fichero SQLite | `./data/prospect.db` |
| `DISCOVERY_PROVIDER` | `auto`, `google` u `osm` | `auto` |
| `NOMINATIM_USER_AGENT` | User-Agent propio con un contacto real (exigido por Nominatim/Overpass) | Valor genérico: ponle tu email |
| `OVERPASS_URL`, `NOMINATIM_URL` | Endpoints de OpenStreetMap | Servidores públicos |
| `ANALYSIS_CONCURRENCY`, `FETCH_TIMEOUT_MS` | Empresas analizadas en paralelo y timeout de descarga | 3 y 12000 ms |

El estado de cada integración se ve en `/api/status` y como aviso en la pantalla de Búsquedas.

## Límites conocidos

- Las puntuaciones son heurísticas para priorizar, no una medida científica ni una predicción de conversión.
- Con OpenStreetMap la cobertura es parcial: sin reseñas ni valoración, y webs o teléfonos solo si los voluntarios los han mapeado. Las webs que no responden, bloquean bots o se renderizan solo con JavaScript se marcan como no analizables en lugar de inventar carencias.
- Los mensajes y el informe nunca incluyen datos que no se hayan encontrado; los huecos (por ejemplo `[Tu nombre]`) se rellenan a mano.
