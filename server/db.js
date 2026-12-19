import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { createRequire } from 'node:module';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const EMPTY = { users: [], media: [] };
const DATABASE_URL = process.env.DATABASE_URL || '';

let PgPool = null;
try {
  const require = createRequire(import.meta.url);
  PgPool = require('pg').Pool;
} catch {
  PgPool = null;
}

function ensure() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
  if (!fs.existsSync(DB_PATH)) fs.writeFileSync(DB_PATH, JSON.stringify(EMPTY, null, 2));
}
function load() {
  ensure();
  try {
    const raw = fs.readFileSync(DB_PATH, 'utf-8');
    const data = JSON.parse(raw);
    return { users: Array.isArray(data.users) ? data.users : [], media: Array.isArray(data.media) ? data.media : [] };
  } catch { return { ...EMPTY }; }
}
function save(data) {
  ensure();
  const tmp = DB_PATH + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, DB_PATH);
}

export function uid(prefix = '') { return prefix + crypto.randomBytes(10).toString('hex'); }
export function nowISO() { return new Date().toISOString(); }

let pool = null;
let initPromise = null;

function getPool() {
  if (!DATABASE_URL) return null;
  if (!PgPool) {
    // Nunca cair silenciosamente para JSON quando DATABASE_URL está configurada (evita perda de dados em ambiente efêmero).
    throw new Error('[db] DATABASE_URL definida, mas o pacote "pg" não está instalado. Instale "pg". Recusando fallback para JSON local.');
  }
  if (!pool) {
    pool = new PgPool({
      connectionString: DATABASE_URL,
      ssl: DATABASE_URL.includes('localhost') || DATABASE_URL.includes('127.0.0.1') ? false : { rejectUnauthorized: false },
      max: 5,
      idleTimeoutMillis: 30000,
      connectionTimeoutMillis: 10000,
    });
    pool.on('error', (err) => console.error('[db] pool error', err?.message || err));
  }
  return pool;
}

export function isUsingPostgres() { return !!getPool(); }

export async function initDb() {
  const hasDbUrl = !!String(DATABASE_URL || '').trim();
  const p = getPool();
  if (p) {
    await initPg();
    return { mode: 'postgres' };
  }
  if (hasDbUrl) {
    // Defesa extra: com DATABASE_URL definida, nunca operar em JSON local.
    throw new Error('[db] DATABASE_URL está definida, mas o PostgreSQL não inicializou. Recusando fallback para JSON local para evitar perda de dados.');
  }
  ensure();
  return { mode: 'json-local' };
}

async function initPg() {
  const p = getPool();
  if (!p) return null;
  if (!initPromise) {
    initPromise = (async () => {
      await p.query(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          name TEXT NOT NULL,
          email TEXT NOT NULL UNIQUE,
          password_hash TEXT,
          google_id TEXT UNIQUE,
          picture TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS media (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          kind TEXT NOT NULL CHECK (kind IN ('photo','video')),
          name TEXT NOT NULL,
          mime_type TEXT NOT NULL,
          size BIGINT NOT NULL DEFAULT 0,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          storage JSONB NOT NULL DEFAULT '{}'::jsonb
        );
        CREATE INDEX IF NOT EXISTS idx_media_user_created ON media(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        CREATE INDEX IF NOT EXISTS idx_users_google ON users(google_id);
      `);
      console.log('[db] PostgreSQL pronto');
    })().catch((err) => {
      initPromise = null;
      console.error('[db] falha ao iniciar PostgreSQL:', err?.message || err);
      throw err;
    });
  }
  return initPromise;
}

function rowToUser(r) {
  if (!r) return null;
  return { id: r.id, name: r.name, email: r.email, passwordHash: r.password_hash || null, googleId: r.google_id || null, picture: r.picture || null, createdAt: r.created_at ? new Date(r.created_at).toISOString() : null };
}
function rowToMedia(r) {
  if (!r) return null;
  return { id: r.id, userId: r.user_id, kind: r.kind, name: r.name, mimeType: r.mime_type, size: Number(r.size) || 0, createdAt: r.created_at ? new Date(r.created_at).toISOString() : null, storage: r.storage || {} };
}

export async function getUserByEmail(email) {
  const p = getPool();
  if (p) { await initPg(); const { rows } = await p.query('SELECT * FROM users WHERE lower(email)=lower($1) LIMIT 1', [String(email)]); return rowToUser(rows[0]); }
  const db = load();
  return db.users.find(u => u.email.toLowerCase() === String(email).toLowerCase()) || null;
}
export async function getUserById(id) {
  const p = getPool();
  if (p) { await initPg(); const { rows } = await p.query('SELECT * FROM users WHERE id=$1 LIMIT 1', [id]); return rowToUser(rows[0]); }
  const db = load();
  return db.users.find(u => u.id === id) || null;
}
export async function getUserByGoogleId(googleId) {
  const p = getPool();
  if (p) { await initPg(); const { rows } = await p.query('SELECT * FROM users WHERE google_id=$1 LIMIT 1', [String(googleId)]); return rowToUser(rows[0]); }
  const db = load();
  return db.users.find(u => u.googleId && u.googleId === String(googleId)) || null;
}
export async function createUser({ name, email, passwordHash, googleId = null, picture = null }) {
  const p = getPool();
  const user = { id: uid('usr_'), name, email: String(email).toLowerCase(), passwordHash: passwordHash || null, googleId: googleId || null, picture: picture || null, createdAt: nowISO() };
  if (p) {
    await initPg();
    await p.query(
      `INSERT INTO users (id,name,email,password_hash,google_id,picture,created_at) VALUES ($1,$2,$3,$4,$5,$6,$7)`,
      [user.id, user.name, user.email, user.passwordHash, user.googleId, user.picture, user.createdAt]
    );
    return user;
  }
  const db = load(); db.users.push(user); save(db); return user;
}
export async function updateUser(id, patch) {
  const p = getPool();
  if (p) {
    await initPg();
    const cur = await getUserById(id);
    if (!cur) return null;
    const next = { ...cur, ...patch, email: (patch.email ?? cur.email).toLowerCase() };
    await p.query(
      `UPDATE users SET name=$2, email=$3, password_hash=$4, google_id=$5, picture=$6 WHERE id=$1`,
      [id, next.name, next.email, next.passwordHash || null, next.googleId || null, next.picture || null]
    );
    return await getUserById(id);
  }
  const db = load();
  const i = db.users.findIndex(u => u.id === id);
  if (i === -1) return null;
  db.users[i] = { ...db.users[i], ...patch, email: (patch.email ?? db.users[i].email).toLowerCase() };
  save(db); return db.users[i];
}

export async function listMedia(userId) {
  const p = getPool();
  if (p) { await initPg(); const { rows } = await p.query('SELECT * FROM media WHERE user_id=$1 ORDER BY created_at DESC', [userId]); return rows.map(rowToMedia).filter(m => m && m.id); }
  const db = load();
  return (db.media || []).map(rowToMedia).filter(m => m && m.id && m.userId === userId).sort((a, b) => String(b.createdAt || '').localeCompare(String(a.createdAt || '')));
}
export async function getMediaById(userId, id) {
  const p = getPool();
  if (p) { await initPg(); const { rows } = await p.query('SELECT * FROM media WHERE user_id=$1 AND id=$2 LIMIT 1', [userId, id]); return rowToMedia(rows[0]); }
  const db = load();
  return db.media.find(m => m.userId === userId && m.id === id) || null;
}
export async function insertMedia(item) {
  const p = getPool();
  if (p) {
    await initPg();
    await p.query(
      `INSERT INTO media (id,user_id,kind,name,mime_type,size,created_at,storage) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [item.id, item.userId, item.kind, item.name, item.mimeType, Number(item.size) || 0, item.createdAt, JSON.stringify(item.storage || {})]
    );
    return item;
  }
  const db = load(); db.media.push(item); save(db); return item;
}
export async function deleteMedia(userId, id) {
  const p = getPool();
  if (p) { await initPg(); const r = await p.query('DELETE FROM media WHERE user_id=$1 AND id=$2', [userId, id]); return r.rowCount > 0; }
  const db = load();
  const before = db.media.length;
  db.media = db.media.filter(m => !(m.userId === userId && m.id === id));
  if (db.media.length !== before) save(db);
  return db.media.length !== before;
}
export async function getStats(userId) {
  const p = getPool();
  if (p) {
    await initPg();
    const { rows } = await p.query(
      `SELECT kind, COUNT(*)::int AS count, COALESCE(SUM(size),0)::bigint AS bytes FROM media WHERE user_id=$1 GROUP BY kind`,
      [userId]
    );
    const base = { photosCount: 0, videosCount: 0, totalCount: 0, totalBytes: 0, photoBytes: 0, videoBytes: 0 };
    for (const r of rows) {
      const c = Number(r.count) || 0;
      const b = Number(r.bytes) || 0;
      if (r.kind === 'photo') { base.photosCount = c; base.photoBytes = b; }
      if (r.kind === 'video') { base.videosCount = c; base.videoBytes = b; }
      base.totalCount += c;
      base.totalBytes += b;
    }
    return base;
  }
  const items = await listMedia(userId);
  const photos = items.filter(i => i.kind === 'photo');
  const videos = items.filter(i => i.kind === 'video');
  return {
    photosCount: photos.length,
    videosCount: videos.length,
    totalCount: items.length,
    totalBytes: items.reduce((s, i) => s + (Number(i.size) || 0), 0),
    photoBytes: photos.reduce((s, i) => s + (Number(i.size) || 0), 0),
    videoBytes: videos.reduce((s, i) => s + (Number(i.size) || 0), 0),
  };
}
