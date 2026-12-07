import fs from 'node:fs'
import path from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { config } from './config.ts'

// Append only: never edit a migration that has shipped.
const MIGRATIONS = [
  `
  CREATE TABLE submissions (
    id TEXT PRIMARY KEY,
    receipt_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL,
    source TEXT NOT NULL CHECK (source IN ('online','agent','basic')),
    agent_id INTEGER REFERENCES users(id),
    campaign TEXT,
    device_hash TEXT,
    use TEXT NOT NULL,
    kind TEXT NOT NULL,
    type TEXT NOT NULL,
    area_id INTEGER NOT NULL,
    micro_area TEXT,
    lga TEXT NOT NULL,
    state TEXT NOT NULL DEFAULT 'Lagos',
    cell TEXT,
    location_method TEXT NOT NULL,
    area_version TEXT NOT NULL,
    amount INTEGER NOT NULL,
    period TEXT NOT NULL,
    years INTEGER NOT NULL,
    annual INTEGER NOT NULL,
    start_year INTEGER NOT NULL,
    start_month INTEGER NOT NULL,
    tenancy TEXT,
    previous_annual INTEGER,
    band TEXT, hours TEXT, meter TEXT, road TEXT, flooding TEXT, water TEXT, units TEXT, age TEXT, gated TEXT,
    size TEXT, floor TEXT, main_road TEXT, floor_area INTEGER,
    duration INTEGER NOT NULL,
    quality INTEGER NOT NULL,
    flags TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL CHECK (status IN ('valid','review','held','rejected')),
    reviewed_at INTEGER,
    reviewed_by INTEGER REFERENCES users(id)
  ) STRICT;
  CREATE INDEX sub_area ON submissions(area_id, type, status);
  CREATE INDEX sub_created ON submissions(created_at);
  CREATE INDEX sub_status ON submissions(status);
  CREATE INDEX sub_device ON submissions(device_hash) WHERE device_hash IS NOT NULL;

  CREATE TABLE users (
    id INTEGER PRIMARY KEY,
    code TEXT NOT NULL UNIQUE COLLATE NOCASE,
    name TEXT NOT NULL,
    role TEXT NOT NULL CHECK (role IN ('admin','analyst','agent')),
    password_hash TEXT NOT NULL,
    totp_secret TEXT,
    daily_target INTEGER NOT NULL DEFAULT 25,
    areas TEXT NOT NULL DEFAULT '',
    active INTEGER NOT NULL DEFAULT 1
  ) STRICT;

  CREATE TABLE sessions (
    token_hash TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  ) STRICT;

  CREATE TABLE audit (
    id INTEGER PRIMARY KEY, at INTEGER NOT NULL, actor TEXT NOT NULL, action TEXT NOT NULL, detail TEXT NOT NULL
  ) STRICT;

  -- Daily totals only. Nothing here belongs to a person.
  CREATE TABLE counters (
    day TEXT NOT NULL, name TEXT NOT NULL, campaign TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (day, name, campaign)
  ) STRICT;

  -- Listing medians (asking rents), entered by the team.
  CREATE TABLE asking (
    area_id INTEGER NOT NULL, type TEXT NOT NULL, median INTEGER NOT NULL, q1 INTEGER, q3 INTEGER,
    source TEXT NOT NULL, as_of TEXT NOT NULL, PRIMARY KEY (area_id, type)
  ) STRICT;

  -- The public page only uses answers received before the latest release.
  CREATE TABLE releases (id INTEGER PRIMARY KEY, at INTEGER NOT NULL, next_date TEXT NOT NULL, by TEXT NOT NULL) STRICT;
  `,
  // Burst checks count the last 10 minutes for one area or one link, on every submission.
  `
  CREATE INDEX sub_area_created ON submissions(area_id, created_at);
  CREATE INDEX sub_campaign_created ON submissions(campaign, created_at) WHERE campaign IS NOT NULL;
  `,
]

export function openDb(file: string) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true })
  const db = new DatabaseSync(file)
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA secure_delete = ON;')
  const { user_version } = db.prepare('PRAGMA user_version').get() as { user_version: number }
  for (let v = user_version; v < MIGRATIONS.length; v++) {
    db.exec(`BEGIN; ${MIGRATIONS[v]} PRAGMA user_version = ${v + 1}; COMMIT;`)
  }
  return db
}

export const db = openDb(config.dbFile)

type P = string | number | null
export const all = <T>(sql: string, ...params: P[]) => db.prepare(sql).all(...params) as T[]
export const get = <T>(sql: string, ...params: P[]) => db.prepare(sql).get(...params) as T | undefined
export const run = (sql: string, ...params: P[]) => db.prepare(sql).run(...params)

/** Everything here is synchronous, so a transaction can never interleave with another request. */
export function tx<T>(fn: () => T): T {
  db.exec('BEGIN IMMEDIATE')
  try {
    const out = fn()
    db.exec('COMMIT')
    return out
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}

export const audit = (actor: string, action: string, detail = '') =>
  run('INSERT INTO audit (at, actor, action, detail) VALUES (?, ?, ?, ?)', Date.now(), actor, action, detail)

/** Lagos is UTC+1 all year. */
export const lagosDay = (t = Date.now()) => new Date(t + 36e5).toISOString().slice(0, 10)
export const lagosDayStart = (t = Date.now()) => Date.parse(`${lagosDay(t)}T00:00:00+01:00`)

export const count = (name: string, campaign = '') =>
  run('INSERT INTO counters (day, name, campaign, n) VALUES (?, ?, ?, 1) ON CONFLICT DO UPDATE SET n = n + 1', lagosDay(), name, campaign)

/** Device hashes are only needed for the 30-day repeat check, so they are dropped afterwards. */
export function purge(now = Date.now()) {
  run('UPDATE submissions SET device_hash = NULL WHERE device_hash IS NOT NULL AND created_at < ?', now - 30 * 864e5)
  run('DELETE FROM sessions WHERE expires_at < ?', now)
}
