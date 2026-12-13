import { DatabaseSync } from 'node:sqlite';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const defaultDbPath = process.env.VERCEL
  ? path.join(os.tmpdir(), 'leads.db')
  : path.resolve(process.cwd(), 'data', 'leads.db');
const dbPath = process.env.DATABASE_PATH || defaultDbPath;
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const rawDb = new DatabaseSync(dbPath);
rawDb.exec('PRAGMA journal_mode = WAL;');
rawDb.exec('PRAGMA foreign_keys = ON;');

// Attach a better-sqlite3 compatible .transaction(fn) helper on top of node:sqlite
const db = Object.assign(rawDb, {
  transaction(fn) {
    return (...args) => {
      rawDb.exec('BEGIN IMMEDIATE');
      try {
        const res = fn(...args);
        rawDb.exec('COMMIT');
        return res;
      } catch (err) {
        try {
          rawDb.exec('ROLLBACK');
        } catch {
          // ignore rollback error
        }
        throw err;
      }
    };
  },
});

db.exec(`
  CREATE TABLE IF NOT EXISTS leads (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    place_id TEXT UNIQUE,
    business_name TEXT NOT NULL,
    niche TEXT NOT NULL,
    city TEXT NOT NULL,
    address TEXT,
    phone TEXT,
    website TEXT,
    rating REAL,
    reviews_count INTEGER DEFAULT 0,
    google_maps_url TEXT,
    email TEXT,
    email_source TEXT,
    email_status TEXT DEFAULT 'no_email',
    site_type TEXT DEFAULT 'unknown',
    is_ecommerce INTEGER DEFAULT 0,
    audit_status TEXT DEFAULT 'pending',
    audit_ssl INTEGER,
    audit_mobile_viewport INTEGER,
    audit_cms TEXT,
    audit_ecommerce_signals TEXT DEFAULT '[]',
    audit_copyright_year INTEGER,
    audit_copyright_outdated INTEGER,
    audit_load_time_ms INTEGER,
    audit_slow_speed INTEGER,
    audit_score INTEGER DEFAULT 0,
    audit_summary TEXT,
    audit_findings TEXT DEFAULT '[]',
    ai_subject TEXT,
    ai_body TEXT,
    ai_hook_used TEXT,
    ai_provider TEXT,
    pipeline_stage TEXT DEFAULT 'New',
    sent_at TEXT,
    notes TEXT,
    created_at TEXT DEFAULT (datetime('now')),
    updated_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT
  );

  CREATE TABLE IF NOT EXISTS scrape_runs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    niche TEXT,
    city TEXT,
    total_raw INTEGER DEFAULT 0,
    filtered_chains INTEGER DEFAULT 0,
    filtered_high_reviews INTEGER DEFAULT 0,
    filtered_ecommerce INTEGER DEFAULT 0,
    saved_count INTEGER DEFAULT 0,
    mode TEXT DEFAULT 'serpapi',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    email TEXT,
    password_hash TEXT NOT NULL,
    role TEXT DEFAULT 'user',
    created_at TEXT DEFAULT (datetime('now'))
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id INTEGER NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT DEFAULT (datetime('now')),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE INDEX IF NOT EXISTS idx_leads_niche ON leads(niche);
  CREATE INDEX IF NOT EXISTS idx_leads_pipeline ON leads(pipeline_stage);
  CREATE INDEX IF NOT EXISTS idx_leads_email_status ON leads(email_status);
  CREATE INDEX IF NOT EXISTS idx_leads_site_type ON leads(site_type);
`);

const DEFAULT_SETTINGS = {
  serpapi_key: process.env.SERPAPI_KEY || '',
  ai_provider: process.env.AI_PROVIDER || 'gemini',
  openai_api_key: process.env.OPENAI_API_KEY || '',
  openai_model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
  gemini_api_key: process.env.GEMINI_API_KEY || '',
  gemini_model: process.env.GEMINI_MODEL || 'gemini-3.1-pro-preview',
  gmail_user: process.env.GMAIL_USER || '',
  gmail_app_password: process.env.GMAIL_APP_PASSWORD || '',
  agency_name: process.env.AGENCY_NAME || 'Daily AI Digital',
  sender_name: process.env.SENDER_NAME || 'Alex',
  zoho_region: process.env.ZOHO_REGION || 'com',
  exclude_ecommerce_on_scrape: 'true',
  max_reviews_threshold: '350',
};

const insertSetting = db.prepare(`
  INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)
`);

for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
  insertSetting.run(key, value);
}

export function getSettings() {
  const rows = db.prepare('SELECT key, value FROM settings').all();
  const result = { ...DEFAULT_SETTINGS };
  for (const row of rows) {
    result[row.key] = row.value;
  }
  return result;
}

export function updateSettings(updates) {
  const upsert = db.prepare(`
    INSERT INTO settings (key, value) VALUES (?, ?)
    ON CONFLICT(key) DO UPDATE SET value = excluded.value
  `);
  const tx = db.transaction((entries) => {
    for (const [key, value] of entries) {
      if (key in DEFAULT_SETTINGS && value !== undefined) {
        upsert.run(key, String(value));
      }
    }
  });
  tx(Object.entries(updates));
  return getSettings();
}

export function parseLeadRow(row) {
  if (!row) return null;
  let findings = [];
  let ecomSignals = [];
  try {
    findings = JSON.parse(row.audit_findings || '[]');
  } catch {
    findings = [];
  }
  try {
    ecomSignals = JSON.parse(row.audit_ecommerce_signals || '[]');
  } catch {
    ecomSignals = [];
  }
  return {
    ...row,
    is_ecommerce: Boolean(row.is_ecommerce),
    audit_ssl: row.audit_ssl === null ? null : Boolean(row.audit_ssl),
    audit_mobile_viewport:
      row.audit_mobile_viewport === null ? null : Boolean(row.audit_mobile_viewport),
    audit_copyright_outdated:
      row.audit_copyright_outdated === null ? null : Boolean(row.audit_copyright_outdated),
    audit_slow_speed: row.audit_slow_speed === null ? null : Boolean(row.audit_slow_speed),
    audit_findings: findings,
    audit_ecommerce_signals: ecomSignals,
  };
}

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(String(password), salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

// Seed default admin account if no users exist yet
const userCountRow = db.prepare('SELECT COUNT(*) AS count FROM users').get();
if (!userCountRow || userCountRow.count === 0) {
  const defaultUsername = (process.env.ADMIN_USERNAME || 'admin').trim();
  const defaultPassword = process.env.ADMIN_PASSWORD || 'admin123';
  db.prepare(
    'INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)'
  ).run(defaultUsername, '', hashPassword(defaultPassword), 'admin');
}

export function createUser({ username, email = '', password }) {
  const cleanUsername = String(username || '').trim();
  if (!cleanUsername || cleanUsername.length < 3) {
    throw new Error('Username must be at least 3 characters.');
  }
  if (!password || String(password).length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }
  const existing = db
    .prepare('SELECT id FROM users WHERE LOWER(username) = LOWER(?)')
    .get(cleanUsername);
  if (existing) {
    throw new Error('Username is already taken.');
  }
  const res = db
    .prepare('INSERT INTO users (username, email, password_hash, role) VALUES (?, ?, ?, ?)')
    .run(cleanUsername, String(email || '').trim(), hashPassword(password), 'user');
  return db
    .prepare('SELECT id, username, email, role, created_at FROM users WHERE id = ?')
    .get(res.lastInsertRowid);
}

export function authenticateUser({ username, password }) {
  const cleanUsername = String(username || '').trim();
  if (!cleanUsername || !password) return null;
  const row = db
    .prepare('SELECT id, username, email, password_hash, role, created_at FROM users WHERE LOWER(username) = LOWER(?)')
    .get(cleanUsername);
  if (!row || !verifyPassword(password, row.password_hash)) {
    return null;
  }
  const { password_hash: _ignored, ...safeUser } = row;
  return safeUser;
}

export function createSession(userId, ttlDays = 30) {
  const token = crypto.randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO sessions (token, user_id, expires_at) VALUES (?, ?, ?)').run(
    token,
    userId,
    expiresAt
  );
  return { token, expiresAt };
}

export function getSessionUser(token) {
  if (!token) return null;
  const row = db
    .prepare(
      `SELECT u.id, u.username, u.email, u.role, u.created_at, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token = ?`
    )
    .get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  const { expires_at: _exp, ...user } = row;
  return user;
}

export function deleteSession(token) {
  if (!token) return;
  db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
}

export default db;
