import Database from "better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import { config } from "../config";
import { MIGRATIONS } from "./migrations";

const g = globalThis as unknown as { __pi_db?: Database.Database; __pi_db_path?: string };

export function getDb(): Database.Database {
  if (g.__pi_db && g.__pi_db_path === config.databasePath) return g.__pi_db;
  const file = config.databasePath;
  if (file !== ":memory:") fs.mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
  const db = new Database(file);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  g.__pi_db = db;
  g.__pi_db_path = file;
  return db;
}

function migrate(db: Database.Database) {
  const current = db.pragma("user_version", { simple: true }) as number;
  for (let i = current; i < MIGRATIONS.length; i++) {
    db.transaction(() => {
      db.exec(MIGRATIONS[i]);
      db.pragma(`user_version = ${i + 1}`);
    })();
  }
}

export const nowIso = () => new Date().toISOString();
export const newId = () => crypto.randomUUID();
export const json = <T>(v: string | null | undefined, fallback: T): T => {
  if (!v) return fallback;
  try { return JSON.parse(v) as T; } catch { return fallback; }
};
