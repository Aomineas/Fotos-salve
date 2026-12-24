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
    return {
      users: Array.isArray(data.users) ? data.users : [],
      media: Array.isArray(data.media) ? data.media : [],
      albums: Array.isArray(data.albums) ? data.albums : [],
      albumItems: Array.isArray(data.albumItems) ? data.albumItems : [],
    };
  } catch { return { ...EMPTY, albums: [], albumItems: [] }; }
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
        CREATE TABLE IF NOT EXISTS albums (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          name TEXT NOT NULL,
          cover_media_id TEXT,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
        );
        CREATE TABLE IF NOT EXISTS album_items (
          album_id TEXT NOT NULL REFERENCES albums(id) ON DELETE CASCADE,
          media_id TEXT NOT NULL REFERENCES media(id) ON DELETE CASCADE,
          user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
          created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
          PRIMARY KEY (album_id, media_id)
        );
        CREATE INDEX IF NOT EXISTS idx_media_user_created ON media(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
        CREATE INDEX IF NOT EXISTS idx_users_google ON users(google_id);
        CREATE INDEX IF NOT EXISTS idx_albums_user_created ON albums(user_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_album_items_album ON album_items(album_id, created_at DESC);
        CREATE INDEX IF NOT EXISTS idx_album_items_media ON album_items(media_id);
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
  if (p) {
    await initPg();
    const r = await p.query('DELETE FROM media WHERE user_id=$1 AND id=$2', [userId, id]);
    // album_items has ON DELETE CASCADE on media_id; also clear cover refs
    await p.query('UPDATE albums SET cover_media_id=NULL WHERE user_id=$1 AND cover_media_id=$2', [userId, id]).catch(() => {});
    return r.rowCount > 0;
  }
  const db = load();
  const before = db.media.length;
  db.media = db.media.filter(m => !(m.userId === userId && m.id === id));
  db.albumItems = (db.albumItems || []).filter(ai => !(ai.userId === userId && ai.mediaId === id));
  db.albums = (db.albums || []).map(a => (a.userId === userId && a.coverMediaId === id) ? { ...a, coverMediaId: null } : a);
  if (db.media.length !== before) save(db);
  return db.media.length !== before;
}

export async function renameMedia(userId, id, fileName) {
  const name = String(fileName || '').trim().slice(0, 120);
  if (!name) return null;
  const p = getPool();
  if (p) {
    await initPg();
    const r = await p.query(
      'UPDATE media SET file_name=$1 WHERE user_id=$2 AND id=$3 RETURNING id, user_id, kind, file_name, mime, size, tg_file_id, tg_file_unique_id, tg_chat_id, tg_message_id, created_at',
      [name, userId, id]
    );
    return r.rowCount ? rowToMedia(r.rows[0]) : null;
  }
  const db = load();
  const m = db.media.find(x => x.userId === userId && x.id === id);
  if (!m) return null;
  m.fileName = name;
  save(db);
  return m;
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

function rowToAlbum(r) {
  if (!r) return null;
  return {
    id: r.id,
    userId: r.user_id,
    name: r.name,
    coverMediaId: r.cover_media_id || null,
    coverKind: r.cover_kind || null,
    count: Number(r.item_count || 0),
    createdAt: r.created_at instanceof Date ? r.created_at.toISOString() : r.created_at,
  };
}

export async function listAlbums(userId) {
  const p = getPool();
  if (p) {
    await initPg();
    const { rows } = await p.query(
      `SELECT a.*, 
         (SELECT COUNT(*)::int FROM album_items ai WHERE ai.album_id=a.id) AS item_count,
         COALESCE(a.cover_media_id, (SELECT ai2.media_id FROM album_items ai2 WHERE ai2.album_id=a.id ORDER BY ai2.created_at DESC LIMIT 1)) AS cover_media_id,
         (SELECT m.kind FROM media m WHERE m.id = COALESCE(a.cover_media_id, (SELECT ai3.media_id FROM album_items ai3 WHERE ai3.album_id=a.id ORDER BY ai3.created_at DESC LIMIT 1)) LIMIT 1) AS cover_kind
       FROM albums a WHERE a.user_id=$1 ORDER BY a.created_at DESC`,
      [userId]
    );
    return rows.map(rowToAlbum);
  }
  const db = load();
  const albums = (db.albums || []).filter(a => a.userId === userId).sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')));
  const items = db.albumItems || [];
  const media = db.media || [];
  return albums.map(a => {
    const aItems = items.filter(ai => ai.albumId === a.id);
    const coverId = a.coverMediaId || (aItems.sort((x,y)=>String(y.createdAt||'').localeCompare(String(x.createdAt||'')))[0]?.mediaId || null);
    const cover = coverId ? media.find(m => m.id === coverId) : null;
    return { id: a.id, userId: a.userId, name: a.name, coverMediaId: coverId, coverKind: cover?.kind || null, count: aItems.length, createdAt: a.createdAt };
  });
}

export async function createAlbum(userId, name) {
  const p = getPool();
  const album = { id: uid('alb_'), userId, name: String(name || '').trim().slice(0, 80) || 'Novo álbum', coverMediaId: null, createdAt: nowISO() };
  if (p) {
    await initPg();
    await p.query(`INSERT INTO albums (id,user_id,name,cover_media_id,created_at) VALUES ($1,$2,$3,$4,$5)`, [album.id, userId, album.name, null, album.createdAt]);
    return { ...album, count: 0, coverKind: null };
  }
  const db = load(); db.albums = db.albums || []; db.albums.push(album); save(db);
  return { ...album, count: 0, coverKind: null };
}

export async function getAlbum(userId, id) {
  const p = getPool();
  if (p) {
    await initPg();
    const { rows } = await p.query(
      `SELECT a.*,
         (SELECT COUNT(*)::int FROM album_items ai WHERE ai.album_id=a.id) AS item_count,
         COALESCE(a.cover_media_id, (SELECT ai2.media_id FROM album_items ai2 WHERE ai2.album_id=a.id ORDER BY ai2.created_at DESC LIMIT 1)) AS cover_media_id,
         (SELECT m.kind FROM media m WHERE m.id = COALESCE(a.cover_media_id, (SELECT ai3.media_id FROM album_items ai3 WHERE ai3.album_id=a.id ORDER BY ai3.created_at DESC LIMIT 1)) LIMIT 1) AS cover_kind
       FROM albums a WHERE a.user_id=$1 AND a.id=$2 LIMIT 1`,
      [userId, id]
    );
    return rowToAlbum(rows[0]);
  }
  const db = load();
  const a = (db.albums || []).find(x => x.userId === userId && x.id === id);
  if (!a) return null;
  const items = (db.albumItems || []).filter(ai => ai.albumId === a.id);
  const coverId = a.coverMediaId || (items[0]?.mediaId || null);
  const cover = coverId ? (db.media || []).find(m => m.id === coverId) : null;
  return { id: a.id, userId: a.userId, name: a.name, coverMediaId: coverId, coverKind: cover?.kind || null, count: items.length, createdAt: a.createdAt };
}

export async function renameAlbum(userId, id, name) {
  const next = String(name || '').trim().slice(0, 80);
  if (!next) return null;
  const p = getPool();
  if (p) {
    await initPg();
    const { rows } = await p.query(`UPDATE albums SET name=$3 WHERE user_id=$1 AND id=$2 RETURNING *`, [userId, id, next]);
    if (!rows[0]) return null;
    return getAlbum(userId, id);
  }
  const db = load(); db.albums = db.albums || [];
  const a = db.albums.find(x => x.userId === userId && x.id === id);
  if (!a) return null; a.name = next; save(db); return getAlbum(userId, id);
}

export async function deleteAlbum(userId, id) {
  const p = getPool();
  if (p) { await initPg(); const r = await p.query('DELETE FROM albums WHERE user_id=$1 AND id=$2', [userId, id]); return r.rowCount > 0; }
  const db = load();
  const before = (db.albums || []).length;
  db.albums = (db.albums || []).filter(a => !(a.userId === userId && a.id === id));
  db.albumItems = (db.albumItems || []).filter(ai => !(ai.userId === userId && ai.albumId === id));
  if ((db.albums || []).length !== before) save(db);
  return (db.albums || []).length !== before;
}

export async function addAlbumItems(userId, albumId, mediaIds) {
  const ids = Array.from(new Set((mediaIds || []).map(String).filter(Boolean))).slice(0, 200);
  if (!ids.length) return { added: 0 };
  const p = getPool();
  if (p) {
    await initPg();
    const a = await getAlbum(userId, albumId);
    if (!a) return { added: 0, notFound: true };
    let added = 0;
    for (const mid of ids) {
      const r = await p.query(
        `INSERT INTO album_items (album_id, media_id, user_id, created_at)
         SELECT $1, m.id, $2, NOW() FROM media m WHERE m.id=$3 AND m.user_id=$2
         ON CONFLICT (album_id, media_id) DO NOTHING`,
        [albumId, userId, mid]
      );
      added += r.rowCount || 0;
    }
    return { added };
  }
  const db = load();
  const a = (db.albums || []).find(x => x.userId === userId && x.id === albumId);
  if (!a) return { added: 0, notFound: true };
  db.albumItems = db.albumItems || [];
  let added = 0;
  for (const mid of ids) {
    const owns = (db.media || []).some(m => m.id === mid && m.userId === userId);
    if (!owns) continue;
    if (db.albumItems.some(ai => ai.albumId === albumId && ai.mediaId === mid)) continue;
    db.albumItems.push({ albumId, mediaId: mid, userId, createdAt: nowISO() });
    added++;
  }
  if (added) save(db);
  return { added };
}

export async function removeAlbumItems(userId, albumId, mediaIds) {
  const ids = Array.from(new Set((mediaIds || []).map(String).filter(Boolean)));
  if (!ids.length) return { removed: 0 };
  const p = getPool();
  if (p) {
    await initPg();
    const r = await p.query(`DELETE FROM album_items WHERE user_id=$1 AND album_id=$2 AND media_id = ANY($3::text[])`, [userId, albumId, ids]);
    return { removed: r.rowCount || 0 };
  }
  const db = load();
  const before = (db.albumItems || []).length;
  db.albumItems = (db.albumItems || []).filter(ai => !(ai.userId === userId && ai.albumId === albumId && ids.includes(ai.mediaId)));
  const removed = before - db.albumItems.length;
  if (removed) save(db);
  return { removed };
}

export async function listAlbumMedia(userId, albumId) {
  const p = getPool();
  if (p) {
    await initPg();
    const { rows } = await p.query(
      `SELECT m.* FROM album_items ai JOIN media m ON m.id = ai.media_id
       WHERE ai.album_id=$1 AND ai.user_id=$2 ORDER BY ai.created_at DESC`,
      [albumId, userId]
    );
    return rows.map(rowToMedia);
  }
  const db = load();
  const ids = (db.albumItems || []).filter(ai => ai.userId === userId && ai.albumId === albumId)
    .sort((a,b)=>String(b.createdAt||'').localeCompare(String(a.createdAt||'')))
    .map(ai => ai.mediaId);
  const map = new Map((db.media || []).map(m => [m.id, m]));
  return ids.map(id => map.get(id)).filter(Boolean);
}
