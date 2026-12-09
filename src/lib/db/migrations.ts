/** Migraciones secuenciales. Añade nuevas al final; nunca edites las ya publicadas. */
export const MIGRATIONS: string[] = [
  `
  CREATE TABLE searches (
    id TEXT PRIMARY KEY,
    niche TEXT NOT NULL,
    location TEXT NOT NULL,
    requested_count INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',      -- pending | running | completed | failed
    provider TEXT,
    found_count INTEGER NOT NULL DEFAULT 0,
    analyzed_count INTEGER NOT NULL DEFAULT 0,
    notes TEXT NOT NULL DEFAULT '[]',            -- JSON string[]
    error TEXT,
    created_at TEXT NOT NULL,
    finished_at TEXT
  );

  CREATE TABLE companies (
    id TEXT PRIMARY KEY,
    dedupe_key TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    niche TEXT,
    category TEXT,
    address TEXT,
    city TEXT,
    lat REAL,
    lng REAL,
    phone TEXT,
    email TEXT,
    website TEXT,
    rating REAL,
    review_count INTEGER,
    opening_hours TEXT,                          -- JSON
    socials TEXT NOT NULL DEFAULT '{}',          -- JSON
    business_status TEXT,
    source TEXT NOT NULL,
    source_id TEXT NOT NULL,
    source_url TEXT,
    provenance TEXT NOT NULL DEFAULT '{}',       -- JSON: campo -> {source, fetchedAt}
    missing_fields TEXT NOT NULL DEFAULT '[]',
    source_fetched_at TEXT NOT NULL,
    -- CRM
    crm_stage TEXT NOT NULL DEFAULT 'nueva',
    crm_owner TEXT,
    crm_next_action TEXT,
    crm_follow_up_date TEXT,                     -- YYYY-MM-DD
    -- Resumen de la última analisis (denormalizado para filtrar rápido)
    score INTEGER,
    score_confidence INTEGER,
    opportunity_count INTEGER NOT NULL DEFAULT 0,
    last_analyzed_at TEXT,
    first_seen_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE INDEX idx_companies_stage ON companies(crm_stage);
  CREATE INDEX idx_companies_score ON companies(score);
  CREATE INDEX idx_companies_niche ON companies(niche);
  CREATE INDEX idx_companies_city ON companies(city);

  CREATE TABLE search_results (
    search_id TEXT NOT NULL REFERENCES searches(id) ON DELETE CASCADE,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    rank INTEGER NOT NULL,
    PRIMARY KEY (search_id, company_id)
  );

  CREATE TABLE website_snapshots (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    url TEXT NOT NULL,
    reachable INTEGER NOT NULL,
    signals TEXT NOT NULL,                       -- JSON WebsiteSignals
    text_excerpt TEXT,
    fetched_at TEXT NOT NULL
  );
  CREATE INDEX idx_snapshots_company ON website_snapshots(company_id);

  CREATE TABLE analyses (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    snapshot_id TEXT REFERENCES website_snapshots(id) ON DELETE SET NULL,
    engine TEXT NOT NULL,                        -- llm | rules
    model TEXT,
    summary TEXT NOT NULL,
    assessment TEXT NOT NULL,                    -- JSON: calidad web, propuesta, presencia digital, reputación...
    score INTEGER NOT NULL,
    score_confidence INTEGER NOT NULL,
    score_breakdown TEXT NOT NULL,               -- JSON ScoreResult
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_analyses_company ON analyses(company_id, created_at);

  CREATE TABLE opportunities (
    id TEXT PRIMARY KEY,
    analysis_id TEXT NOT NULL REFERENCES analyses(id) ON DELETE CASCADE,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    type TEXT NOT NULL,
    title TEXT NOT NULL,
    problem TEXT NOT NULL,
    evidence TEXT NOT NULL,                      -- JSON string[]
    consequence TEXT NOT NULL,
    solution TEXT NOT NULL,
    service TEXT NOT NULL,
    impact TEXT NOT NULL,
    severity INTEGER NOT NULL,
    confidence TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_opps_company ON opportunities(company_id);
  CREATE INDEX idx_opps_type ON opportunities(type);
  CREATE INDEX idx_opps_service ON opportunities(service);

  CREATE TABLE messages (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    channel TEXT NOT NULL,                       -- email | linkedin | whatsapp
    subject TEXT,
    body TEXT NOT NULL,
    opportunity_ids TEXT NOT NULL DEFAULT '[]',
    engine TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_messages_company ON messages(company_id);

  CREATE TABLE reports (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    analysis_id TEXT REFERENCES analyses(id) ON DELETE SET NULL,
    title TEXT NOT NULL,
    content TEXT NOT NULL,                       -- JSON estructurado del informe
    file_path TEXT,                              -- PDF generado, si existe
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_reports_company ON reports(company_id);

  CREATE TABLE notes (
    id TEXT PRIMARY KEY,
    company_id TEXT NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
    body TEXT NOT NULL,
    author TEXT,
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_notes_company ON notes(company_id);

  CREATE TABLE activities (
    id TEXT PRIMARY KEY,
    company_id TEXT REFERENCES companies(id) ON DELETE CASCADE,
    search_id TEXT REFERENCES searches(id) ON DELETE CASCADE,
    type TEXT NOT NULL,       -- search_started | search_completed | company_found | analysis_completed | stage_changed | note_added | message_created | report_created | crm_updated
    description TEXT NOT NULL,
    meta TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL
  );
  CREATE INDEX idx_activities_created ON activities(created_at);
  `,
];
