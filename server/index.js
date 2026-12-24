import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authRequired, hashPassword, publicUser, signToken, verifyPassword } from './auth.js';
import { createUser, deleteMedia, renameMedia, getMediaById, getStats, getUserByEmail, getUserByGoogleId, insertMedia, listMedia, nowISO, uid, updateUser, isUsingPostgres, initDb, listAlbums, createAlbum, getAlbum, renameAlbum, deleteAlbum, addAlbumItems, removeAlbumItems, listAlbumMedia } from './db.js';
import { deleteTelegramMessage, fetchTelegramFileStream, getStorageStatus, isStorageReady, sendCode, confirmCode, confirmPassword, sendMedia, logoutStorage } from './telegram.js';
import { makeVideoThumbJpeg } from './thumb.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.set('trust proxy', 1);
app.disable('x-powered-by');
const PORT = Number(process.env.PORT || 8787);
const ADMIN_KEY = process.env.ADMIN_KEY || process.env.ADMIN_SETUP_KEY || '';
const USER_QUOTA_BYTES = Number(process.env.USER_QUOTA_BYTES || (50 * 1024 * 1024 * 1024)); // 50 GB por usuário
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 1024 * 1024 * 2000 } });

async function getUserUsedBytes(userId) {
  try {
    const st = await getStats(userId);
    return Number(st?.totalBytes || 0);
  } catch { return 0; }
}

const ALLOW_ORIGINS = String(process.env.ALLOW_ORIGINS || '').split(',').map(s => s.trim()).filter(Boolean);
const corsOptions = {
  origin(origin, cb) {
    if (!origin) return cb(null, true); // mobile apps / curl / same-origin
    if (!ALLOW_ORIGINS.length) return cb(null, true); // default: allow (compat)
    if (ALLOW_ORIGINS.includes(origin)) return cb(null, true);
    return cb(null, false);
  },
  methods: ['GET','POST','PUT','PATCH','DELETE','OPTIONS'],
  allowedHeaders: ['Content-Type','Authorization','x-admin-key','x-setup-key','bypass-tunnel-reminder'],
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json({ limit: '2mb' }));
// Downloads (APK) servidos fora de /public para n?o serem embutidos no bundle do app
// IMPORTANTE: servir /public/downloads (onde o release ? publicado) ANTES do fallback /downloads.
function apkHeaders(res, filePath) {
  if (String(filePath).toLowerCase().endsWith('.apk')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    res.setHeader('Surrogate-Control', 'no-store');
    res.setHeader('Content-Type', 'application/vnd.android.package-archive');
    res.setHeader('Content-Disposition', 'attachment; filename="Fotos-Salve.apk"');
  }
}
app.use('/downloads', express.static(path.join(__dirname, '..', 'public', 'downloads'), { setHeaders: apkHeaders }));
app.use('/downloads', express.static(path.join(__dirname, '..', 'downloads'), { setHeaders: apkHeaders }));

// Basic in-memory rate limit (per IP + route bucket)
function createRateLimiter({ windowMs, max }) {
  const hits = new Map();
  return (req, res, next) => {
    const now = Date.now();
    const ip = (req.ip || req.socket?.remoteAddress || 'unknown').toString();
    const key = ip + '|' + (req.baseUrl || '') + '|' + (req.path || '');
    let rec = hits.get(key);
    if (!rec || (now - rec.start) > windowMs) { rec = { start: now, count: 0 }; hits.set(key, rec); }
    rec.count += 1;
    if (rec.count > max) {
      const retry = Math.max(1, Math.ceil((rec.start + windowMs - now) / 1000));
      res.set('Retry-After', String(retry));
      return res.status(429).json({ error: 'Muitas tentativas. Aguarde um pouco e tente novamente.' });
    }
    // lazy cleanup occasionally
    if (hits.size > 5000) {
      for (const [k, v] of hits) { if ((now - v.start) > windowMs) hits.delete(k); }
    }
    next();
  };
}
const authLimiter = createRateLimiter({ windowMs: 15 * 60 * 1000, max: 40 });
const actionLimiter = createRateLimiter({ windowMs: 10 * 60 * 1000, max: 120 });

app.get('/api/health', (_req, res) => {
  const dbMode = isUsingPostgres() ? 'postgres' : 'json-local';
  const persistent = dbMode === 'postgres';
  res.json({ ok: true, name: 'Fotos Salve', ts: new Date().toISOString(), dbMode, persistent, ...(persistent ? {} : { warning: 'Armazenamento NÃO persistente (json-local). Defina DATABASE_URL para não perder dados.' }) });
});

const APP_APK_URL = String(process.env.APP_APK_URL || '').trim(); // optional absolute override

function readVersionManifest() {
  try {
    const p = path.join(__dirname, '..', 'public', 'version.json');
    const raw = fs.readFileSync(p, 'utf8');
    const j = JSON.parse(raw);
    return {
      version: String(j.version || '1.4.0'),
      versionCode: Number(j.versionCode || 8),
      apkUrl: String(j.apkUrl || '').trim(),
      notes: String(j.notes || ''),
      required: !!j.required,
      minSupportedCode: Number(j.minSupportedCode || 1),
    };
  } catch {
    return { version: '1.4.0', versionCode: 8, apkUrl: '', notes: '', required: false, minSupportedCode: 1 };
  }
}
function resolvedVersion(req) {
  const m = readVersionManifest();
  // Fonte principal: public/version.json (bumpado a cada release). Env só sobrescreve se for EXPLICITAMENTE maior (evita dashboard preso em versão velha).
  const envV = String(process.env.APP_VERSION || '').trim();
  const envC = Number(process.env.APP_VERSION_CODE || 0);
  let version = m.version || '1.4.0';
  let versionCode = Number(m.versionCode || 8);
  if (envV && envC > versionCode) { version = envV; versionCode = envC; }
  else if (envV && !m.version) { version = envV; versionCode = envC || versionCode; }
  const base = `${req.protocol}://${req.get('host')}`;
  const apkUrl = APP_APK_URL || m.apkUrl || `${base}/downloads/Fotos-Salve.apk`;
  return { version, versionCode, apkUrl, notes: m.notes || '', required: !!m.required, minSupportedCode: m.minSupportedCode || 1 };
}

app.get('/api/public-config', (_req, res) => {
  const ids = googleClientIds();
  res.json({
    googleClientId: ids[0] || '',
    googleEnabled: ids.length > 0,
  });
});

app.get('/download', (req, res) => {
  const { apkUrl } = resolvedVersion(req);
  return res.redirect(302, apkUrl);
});

app.get('/api/app-version', (req, res) => {
  res.json(resolvedVersion(req));
});

const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);
const safeName = (name) => String(name || 'arquivo').replace(/[^\w.\-()\s]/g, '_').slice(0, 120) || 'arquivo';
const kindFromMime = (m) => (m || '').startsWith('video/') ? 'video' : 'photo';

const GOOGLE_CLIENT_ID = String(process.env.GOOGLE_CLIENT_ID || '').trim();
function googleClientIds() {
  return GOOGLE_CLIENT_ID.split(',').map(s => s.trim()).filter(Boolean);
}
async function verifyGoogleCredential(credential) {
  const ids = googleClientIds();
  if (!ids.length) {
    const err = new Error('Login com Google não está configurado no servidor.');
    err.status = 503;
    throw err;
  }
  const resp = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(String(credential || ''))}`);
  const data = await resp.json().catch(() => ({}));
  if (!resp.ok) {
    const err = new Error('Token do Google inválido ou expirado.');
    err.status = 401;
    throw err;
  }
  const aud = String(data.aud || '');
  if (!ids.includes(aud)) {
    const err = new Error('Token do Google não pertence a este app.');
    err.status = 401;
    throw err;
  }
  const email = String(data.email || '').trim().toLowerCase();
  const emailVerified = String(data.email_verified) === 'true' || data.email_verified === true;
  if (!email || !emailVerified) {
    const err = new Error('E-mail do Google não verificado.');
    err.status = 401;
    throw err;
  }
  return {
    googleId: String(data.sub || ''),
    email,
    name: String(data.name || email.split('@')[0] || 'Usuário').trim().slice(0, 80),
    picture: String(data.picture || '').trim() || null,
  };
}

function requireAdmin(req, res, next) {
  const key = req.headers['x-admin-key'] || req.query.key || '';
  // Allow localhost setup without key for convenience during local dev if no key configured
  const isLocal = ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.ip) || req.hostname === 'localhost';
  if (ADMIN_KEY && key === ADMIN_KEY) return next();
  if (!ADMIN_KEY && isLocal) return next();
  return res.status(403).json({ error: 'Acesso administrativo negado.' });
}

// ---------- Auth ----------
app.post('/api/auth/register', authLimiter, asyncHandler(async (req, res) => {
  const { name, email, password } = req.body || {};
  if (!name || String(name).trim().length < 2) return res.status(400).json({ error: 'Informe seu nome.' });
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email))) return res.status(400).json({ error: 'E-mail inválido.' });
  if (!password || String(password).length < 6) return res.status(400).json({ error: 'A senha deve ter pelo menos 6 caracteres.' });
  if (await getUserByEmail(String(email).trim().toLowerCase())) return res.status(409).json({ error: 'Este e-mail já está cadastrado.' });
  const user = await createUser({ name: String(name), email: String(email), passwordHash: hashPassword(String(password)) });
  const token = signToken(user);
  res.status(201).json({ token, user: publicUser(user) });
}));

app.post('/api/auth/login', authLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await getUserByEmail(String(email || '').trim().toLowerCase());
  if (!user || !user.passwordHash) {
    return res.status(401).json({ error: user ? 'Esta conta usa login com Google. Clique em "Continuar com Google".' : 'E-mail ou senha incorretos.' });
  }
  if (!verifyPassword(String(password || ''), user.passwordHash)) {
    return res.status(401).json({ error: 'E-mail ou senha incorretos.' });
  }
  res.json({ token: signToken(user), user: publicUser(user) });
}));

app.post('/api/auth/google', authLimiter, asyncHandler(async (req, res) => {
  const { credential } = req.body || {};
  if (!credential) return res.status(400).json({ error: 'Credencial do Google ausente.' });
  const g = await verifyGoogleCredential(credential);

  let user = await getUserByGoogleId(g.googleId);
  if (!user) {
    const byEmail = await getUserByEmail(g.email);
    if (byEmail) {
      user = await updateUser(byEmail.id, { googleId: g.googleId, picture: byEmail.picture || g.picture || null, name: byEmail.name || g.name });
    } else {
      user = await createUser({
        name: g.name,
        email: g.email,
        passwordHash: null,
        googleId: g.googleId,
        picture: g.picture,
      });
    }
  } else {
    const patch = {};
    if (g.picture && g.picture !== user.picture) patch.picture = g.picture;
    if (!user.name && g.name) patch.name = g.name;
    if (Object.keys(patch).length) user = await updateUser(user.id, patch);
  }

  const token = signToken(user);
  res.json({ token, user: publicUser(user) });
}));

app.get('/api/auth/me', authRequired, asyncHandler(async (req, res) => {
  const ready = await isStorageReady().catch(() => false);
  res.json({ user: publicUser(req.user), storage: { ready } });
}));

app.patch('/api/auth/profile', authRequired, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const patch = {};

  if (body.name !== undefined) {
    const name = String(body.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Nome inválido.' });
    if (name.length > 60) return res.status(400).json({ error: 'Nome muito longo (máx. 60).' });
    patch.name = name;
  }

  if (body.picture !== undefined) {
    const pic = body.picture === null || body.picture === '' ? null : String(body.picture);
    if (pic && !pic.startsWith('data:image/')) return res.status(400).json({ error: 'Formato de foto inválido.' });
    if (pic && pic.length > 2_800_000) return res.status(400).json({ error: 'Foto muito grande (máx. 2MB).' });
    patch.picture = pic;
  }

  if (!Object.keys(patch).length) return res.status(400).json({ error: 'Nada para atualizar.' });
  const updated = await updateUser(req.user.id, patch);
  if (!updated) return res.status(404).json({ error: 'Usuário não encontrado.' });
  res.json({ user: publicUser(updated) });
}));

// ---------- Public storage status (no secrets) ----------
app.get('/api/storage/status', asyncHandler(async (_req, res) => {
  const status = await getStorageStatus();
  // Never leak secrets, only readiness
  res.json({ ready: Boolean(status.ready), configured: Boolean(status.configured) });
}));

// ---------- Admin: Telegram MTProto setup (hidden from end users) ----------
app.get('/api/admin/telegram/status', requireAdmin, asyncHandler(async (_req, res) => {
  const status = await getStorageStatus();
  res.json({ ...status, apiIdSet: Boolean(process.env.TELEGRAM_API_ID), apiHashSet: Boolean(process.env.TELEGRAM_API_HASH), phoneSet: Boolean(process.env.TELEGRAM_PHONE) });
}));

app.post('/api/admin/telegram/send-code', requireAdmin, asyncHandler(async (_req, res) => {
  const r = await sendCode();
  res.json(r);
}));

app.post('/api/admin/telegram/confirm-code', requireAdmin, asyncHandler(async (req, res) => {
  const { code } = req.body || {};
  if (!code) return res.status(400).json({ error: 'Informe o código.' });
  const r = await confirmCode(String(code));
  res.json(r);
}));

app.post('/api/admin/telegram/confirm-password', requireAdmin, asyncHandler(async (req, res) => {
  const { password } = req.body || {};
  if (!password) return res.status(400).json({ error: 'Informe a senha 2FA.' });
  const r = await confirmPassword(String(password));
  res.json(r);
}));

app.post('/api/admin/telegram/logout', requireAdmin, asyncHandler(async (_req, res) => {
  const r = await logoutStorage();
  res.json(r);
}));

// ---------- Media ----------
app.get('/api/stats', authRequired, asyncHandler(async (req, res) => {
  const ready = await isStorageReady().catch(() => false);
  const stats = await getStats(req.user.id);
  const usedBytes = Number(stats?.totalBytes || 0);
  const dbMode = isUsingPostgres() ? 'postgres' : 'json-local';
  res.json({
    ...stats,
    storageReady: ready,
    dbMode,
    persistent: dbMode === 'postgres',
    quota: {
      limitBytes: USER_QUOTA_BYTES,
      usedBytes,
      remainingBytes: Math.max(0, USER_QUOTA_BYTES - usedBytes),
      percent: USER_QUOTA_BYTES > 0 ? Math.min(100, (usedBytes / USER_QUOTA_BYTES) * 100) : 0,
    }
  });
}));

app.get('/api/media', authRequired, asyncHandler(async (req, res) => {
  const items = await listMedia(req.user.id);
  const kind = String(req.query.kind || '');
  res.json({ items: kind ? items.filter(i => i.kind === kind) : items });
}));

app.post('/api/media/upload', actionLimiter, authRequired, upload.single('file'), asyncHandler(async (req, res) => {
  if (!(await isStorageReady())) return res.status(503).json({ error: 'Armazenamento temporariamente indisponível. Tente novamente em instantes.' });
  if (!req.file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  const used = await getUserUsedBytes(req.user.id);
  if (used + Number(req.file.size || 0) > USER_QUOTA_BYTES) {
    const remaining = Math.max(0, USER_QUOTA_BYTES - used);
    return res.status(413).json({ error: `Limite de 50 GB atingido. Espaço restante: ${(remaining/1024/1024/1024).toFixed(2)} GB.`, quota: { limitBytes: USER_QUOTA_BYTES, usedBytes: used, remainingBytes: remaining } });
  }
  const kind = kindFromMime(req.file.mimetype);
  const name = safeName(req.file.originalname);
  const tg = await sendMedia({ fileBuffer: req.file.buffer, fileName: name, mimeType: req.file.mimetype, caption: name });

  // Gera e salva miniatura de vídeo no storage (best-effort). Se ffmpeg não existir, segue sem thumb.
  let thumb = null;
  if (kind === 'video') {
    try {
      const thumbBuf = await makeVideoThumbJpeg(req.file.buffer, { seekSec: 1, width: 480, quality: 4 });
      if (thumbBuf && thumbBuf.length > 512) {
        const thumbName = `thumb-${name.replace(/\.[^.]+$/, '')}.jpg`.slice(0, 120) || 'thumb.jpg';
        const tgThumb = await sendMedia({ fileBuffer: thumbBuf, fileName: thumbName, mimeType: 'image/jpeg', caption: `thumb:${name}` });
        thumb = { messageId: tgThumb.messageId, fileId: tgThumb.fileId, mimeType: 'image/jpeg', name: thumbName, size: thumbBuf.length };
      }
    } catch (e) { console.warn('[upload] thumb video falhou:', e?.message || e); }
  }

  const item = {
    id: uid('med_'),
    userId: req.user.id,
    kind,
    name,
    mimeType: req.file.mimetype || 'application/octet-stream',
    size: req.file.size || 0,
    createdAt: nowISO(),
    storage: { provider: 'cloud', messageId: tg.messageId, fileId: tg.fileId, fileUniqueId: tg.fileUniqueId || null, accessHash: tg.accessHash || null, fileReference: tg.fileReference || null, dcId: tg.dcId || null, ...(thumb ? { thumbMessageId: thumb.messageId, thumbFileId: thumb.fileId, thumbMimeType: thumb.mimeType, thumbName: thumb.name, thumbSize: thumb.size } : {}) },
  };
  await insertMedia(item);
  res.status(201).json({ item });
}));

// Small in-memory media cache (speeds up range requests / reopens; avoids re-downloading from Telegram)
const MEDIA_CACHE_MAX_BYTES = 120 * 1024 * 1024; // 120MB total
const MEDIA_CACHE_MAX_ITEM = 40 * 1024 * 1024;  // cache single items up to 40MB
let _cacheBytes = 0;
const _mediaCache = new Map(); // key -> { buffer, mimeType, fileName, size, ts }
function cacheGet(key) {
  const v = _mediaCache.get(key);
  if (!v) return null;
  v.ts = Date.now();
  return v;
}
function cacheSet(key, val) {
  if (!val?.buffer) return;
  const size = val.buffer.length || 0;
  if (size <= 0 || size > MEDIA_CACHE_MAX_ITEM) return;
  if (_mediaCache.has(key)) { const old = _mediaCache.get(key); _cacheBytes -= old?.buffer?.length || 0; _mediaCache.delete(key); }
  while (_cacheBytes + size > MEDIA_CACHE_MAX_BYTES && _mediaCache.size) {
    // evict oldest
    let oldestK = null, oldestT = Infinity;
    for (const [k, v] of _mediaCache) { if (v.ts < oldestT) { oldestT = v.ts; oldestK = k; } }
    if (!oldestK) break;
    const o = _mediaCache.get(oldestK); _cacheBytes -= o?.buffer?.length || 0; _mediaCache.delete(oldestK);
  }
  _mediaCache.set(key, { ...val, ts: Date.now() }); _cacheBytes += size;
}
async function fetchMediaCached(item) {
  const key = String(item?.storage?.messageId || item?.id || '');
  const hit = key ? cacheGet(key) : null;
  if (hit) return { buffer: hit.buffer, mimeType: hit.mimeType, fileName: hit.fileName, size: hit.size, cached: true };
  const out = await fetchTelegramFileStream(item);
  if (key && out?.buffer) cacheSet(key, out);
  return out;
}

function sendBufferWithRange(req, res, buffer, { mimeType, name, inline }) {
  const total = buffer.length;
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', mimeType || 'application/octet-stream');
  // Immutable content (id-scoped) -> aggressive caching for fast reopen/seek
  res.setHeader('Cache-Control', 'private, max-age=31536000, immutable');
  res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(name || 'arquivo')}"`);
  const range = req.headers.range;
  if (range) {
    const m = /^bytes=(\d*)-(\d*)$/.exec(String(range));
    if (m) {
      let a = m[1] === '' ? 0 : parseInt(m[1], 10);
      let b = m[2] === '' ? total - 1 : parseInt(m[2], 10);
      if (m[1] === '' && m[2] !== '') { const n = parseInt(m[2], 10); a = Math.max(0, total - n); b = total - 1; }
      if (!Number.isNaN(a) && !Number.isNaN(b) && a < total && b >= a) {
        b = Math.min(b, total - 1);
        const chunk = buffer.subarray(a, b + 1);
        res.status(206);
        res.setHeader('Content-Range', `bytes ${a}-${b}/${total}`);
        res.setHeader('Content-Length', chunk.length);
        res.end(chunk);
        return;
      }
      res.status(416).setHeader('Content-Range', `bytes */${total}`).end();
      return;
    }
  }
  res.setHeader('Content-Length', total);
  res.status(200).end(buffer);
}


app.get('/api/media/:id/thumb', authRequired, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  const thumbMessageId = item?.storage?.thumbMessageId;
  if (!thumbMessageId) return res.status(404).json({ error: 'Miniatura não disponível.' });
  const cacheKey = `thumb:${req.user.id}:${req.params.id}:${thumbMessageId}`;
  const hit = cacheGet(cacheKey);
  if (hit) return sendBufferWithRange(req, res, hit.buffer, { mimeType: hit.mimeType || 'image/jpeg', name: hit.fileName || `${item.name}.jpg`, inline: true });
  const out = await fetchTelegramFileStream({ storage: { messageId: thumbMessageId } });
  if (out?.buffer) cacheSet(cacheKey, { buffer: out.buffer, mimeType: out.mimeType || 'image/jpeg', fileName: out.fileName || `${item.name}.jpg`, size: out.size || out.buffer.length });
  sendBufferWithRange(req, res, out.buffer, { mimeType: out.mimeType || 'image/jpeg', name: item.name || 'thumb.jpg', inline: true });
}));
app.get('/api/media/:id/file', authRequired, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  const { buffer, mimeType } = await fetchMediaCached(item);
  sendBufferWithRange(req, res, buffer, { mimeType: mimeType || item.mimeType, name: item.name, inline: true });
}));

app.get('/api/media/:id/download', authRequired, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  const { buffer, mimeType } = await fetchMediaCached(item);
  sendBufferWithRange(req, res, buffer, { mimeType: mimeType || item.mimeType, name: item.name, inline: false });
}));

app.delete('/api/media/:id', authRequired, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  try { if (item.storage?.messageId) await deleteTelegramMessage(item.storage.messageId); } catch { /* ignore */ }
  await deleteMedia(req.user.id, req.params.id);
  res.json({ ok: true });
}));

app.patch('/api/media/:id', authRequired, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.user.id, req.params.id);
  if (!item) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Informe um nome.' });
  const updated = await renameMedia(req.user.id, req.params.id, name);
  if (!updated) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  res.json({ item: updated });
}));

// ---------- Albums ----------
app.get('/api/albums', authRequired, asyncHandler(async (req, res) => {
  const items = await listAlbums(req.user.id);
  res.json({ items });
}));

app.post('/api/albums', authRequired, asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nome do álbum é obrigatório.' });
  if (name.length > 80) return res.status(400).json({ error: 'Nome muito longo (máx. 80).' });
  const itemIds = Array.isArray(req.body?.itemIds) ? req.body.itemIds.map(String) : [];
  const album = await createAlbum(req.user.id, name);
  if (itemIds.length) {
    await addAlbumItems(req.user.id, album.id, itemIds);
  }
  const fresh = await getAlbum(req.user.id, album.id);
  res.status(201).json({ album: fresh || album });
}));

app.get('/api/albums/:id', authRequired, asyncHandler(async (req, res) => {
  const album = await getAlbum(req.user.id, req.params.id);
  if (!album) return res.status(404).json({ error: 'Álbum não encontrado.' });
  const items = await listAlbumMedia(req.user.id, req.params.id);
  res.json({ album, items });
}));

app.patch('/api/albums/:id', authRequired, asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (!name) return res.status(400).json({ error: 'Nome inválido.' });
  if (name.length > 80) return res.status(400).json({ error: 'Nome muito longo (máx. 80).' });
  const album = await renameAlbum(req.user.id, req.params.id, name);
  if (!album) return res.status(404).json({ error: 'Álbum não encontrado.' });
  res.json({ album });
}));

app.delete('/api/albums/:id', authRequired, asyncHandler(async (req, res) => {
  const ok = await deleteAlbum(req.user.id, req.params.id);
  if (!ok) return res.status(404).json({ error: 'Álbum não encontrado.' });
  res.json({ ok: true });
}));

app.post('/api/albums/:id/items', authRequired, asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.mediaIds) ? req.body.mediaIds : [];
  if (!ids.length) return res.status(400).json({ error: 'Selecione ao menos uma foto.' });
  const result = await addAlbumItems(req.user.id, req.params.id, ids);
  if (result?.error) return res.status(404).json({ error: result.error });
  res.json({ ok: true, ...result });
}));

app.delete('/api/albums/:id/items', authRequired, asyncHandler(async (req, res) => {
  const ids = Array.isArray(req.body?.mediaIds) ? req.body.mediaIds : [];
  if (!ids.length) return res.status(400).json({ error: 'Nenhum item informado.' });
  const result = await removeAlbumItems(req.user.id, req.params.id, ids);
  if (result?.error) return res.status(404).json({ error: result.error });
  res.json({ ok: true, ...result });
}));

// ---------- Admin setup page (hidden, for owner only) ----------
app.get('/admin/setup', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="pt-BR"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Fotos Salve - Setup de armazenamento</title>
<style>
  body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1115;color:#eef2f8;margin:0;padding:24px;}
  .wrap{max-width:720px;margin:0 auto;}
  .card{background:#171b24;border:1px solid #2a3140;border-radius:16px;padding:24px;margin-top:18px;box-shadow:0 10px 30px rgba(0,0,0,.25)}
  h1{margin:0 0 6px;font-size:28px} p{color:#aeb8ca;line-height:1.6}
  label{display:block;margin:14px 0 6px;color:#d7deea;font-weight:600;font-size:14px}
  input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #334055;background:#0f131b;color:#fff;font-size:15px;box-sizing:border-box}
  button{margin-top:14px;padding:12px 16px;border-radius:10px;border:0;background:#4f7cff;color:#fff;font-weight:700;cursor:pointer;font-size:14px}
  button:hover{background:#6690ff} button.sec{background:#252b38;color:#e8ecf5;margin-left:8px}
  .row{display:flex;gap:10px;flex-wrap:wrap;align-items:end}.row > div{flex:1;min-width:180px}
  #log{white-space:pre-wrap;background:#0b0e14;border:1px solid #263043;border-radius:10px;padding:14px;margin-top:16px;min-height:54px;color:#cfe3ff;font-size:13px}
  .ok{color:#7ee2a8}.bad{color:#ff9f9f}.muted{color:#93a0b8;font-size:13px}
  .pill{display:inline-block;padding:6px 10px;border-radius:999px;font-size:12px;font-weight:700;background:#1f2735;color:#c9d5ea}
</style></head><body><div class="wrap">
  <h1>Setup de armazenamento</h1>
  <p>Configuração interna do Fotos Salve. Esta página conecta a nuvem do app. <span class="muted">(não aparece para os usuários)</span></p>
  <div class="card">
    <div style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap">
      <div><div class="muted">Status</div><div id="status" class="pill">Carregando...</div></div>
      <button class="sec" onclick="refreshStatus()">Atualizar status</button>
    </div>
    <label>Chave de setup (se configurada)</label>
    <input id="key" type="password" placeholder="ADMIN_SETUP_KEY (deixe vazio se local)" />
    <div class="row" style="margin-top:8px">
      <div style="flex:0 0 auto"><button onclick="sendCode()">1. Enviar código</button></div>
    </div>
    <div class="row">
      <div><label>Código recebido no Telegram/SMS</label><input id="code" placeholder="Ex: 12345" /></div>
      <div style="flex:0 0 auto"><button onclick="confirmCode()">2. Confirmar código</button></div>
    </div>
    <div class="row">
      <div><label>Senha 2FA (se pedir)</label><input id="password" type="password" placeholder="Senha de dois fatores" /></div>
      <div style="flex:0 0 auto"><button onclick="confirmPassword()">3. Confirmar 2FA</button></div>
    </div>
    <div id="log">Pronto.</div>
  </div>
  <div class="card"><p class="muted">Dica: depois de conectar, a sessão fica salva no servidor (<code>data/telegram-session.json</code>). Você não precisa repetir o login. As credenciais de API ficam no <code>.env</code> do servidor.</p></div>
</div>
<script>
  const $ = (id)=>document.getElementById(id);
  const key = ()=> $('key').value.trim();
  function log(msg, cls=''){ const el=$('log'); el.className=cls; el.textContent=msg; }
  async function api(path, body){
    const res = await fetch(path, {method: body ? 'POST':'GET', headers: {'Content-Type':'application/json','x-admin-key': key()}, body: body?JSON.stringify(body):undefined});
    const data = await res.json().catch(()=>({}));
    if(!res.ok) throw new Error(data.error || ('Erro '+res.status));
    return data;
  }
  async function refreshStatus(){
    try{ const s = await api('/api/admin/telegram/status'); const ok = s.ready; $('status').textContent = ok ? ('Conectado' + (s.accountName? ' • '+s.accountName : '')) : (s.hasSession ? 'Sessão salva (aguardando conexão)' : (s.configured ? 'Aguardando login' : 'Faltando TELEGRAM_API_ID/API_HASH/PHONE no .env'));
      $('status').style.background = ok ? '#173726' : '#2a2430'; $('status').style.color = ok ? '#7ee2a8' : '#ffd28a';
      log(JSON.stringify({ready:s.ready, configured:s.configured, apiIdSet:s.apiIdSet, apiHashSet:s.apiHashSet, phoneSet:s.phoneSet, phone:s.phone}, null, 2), ok?'ok':'');
    }catch(e){ log(e.message, 'bad'); $('status').textContent='Erro'; }
  }
  async function sendCode(){ try{ log('Enviando código...'); const r = await api('/api/admin/telegram/send-code', {}); log(r.message || 'Código enviado.', 'ok'); }catch(e){ log(e.message,'bad'); } }
  async function confirmCode(){ try{ log('Confirmando código...'); const r = await api('/api/admin/telegram/confirm-code', {code: $('code').value.trim()}); log(r.message || JSON.stringify(r), r.status==='ok'?'ok':''); if(r.status==='ok') refreshStatus(); }catch(e){ log(e.message,'bad'); } }
  async function confirmPassword(){ try{ log('Confirmando 2FA...'); const r = await api('/api/admin/telegram/confirm-password', {password: $('password').value}); log(r.message || JSON.stringify(r), r.status==='ok'?'ok':''); if(r.status==='ok') refreshStatus(); }catch(e){ log(e.message,'bad'); } }
  refreshStatus();
</script></body></html>`);
});

// ---------- APK download (update) ----------
function findApkPath() {
  const candidates = [
    path.join(__dirname, '..', 'public', 'downloads', 'Fotos-Salve.apk'),
    path.join(__dirname, '..', 'dist', 'downloads', 'Fotos-Salve.apk'),
    path.join(__dirname, '..', 'Fotos-Salve.apk'),
  ];
  for (const p of candidates) { try { if (fs.existsSync(p)) return p; } catch {} }
  return null;
}
app.get('/downloads/Fotos-Salve.apk', (_req, res) => {
  const p = findApkPath();
  if (!p) return res.status(404).json({ error: 'APK não encontrado no servidor.' });
  res.setHeader('Content-Type', 'application/vnd.android.package-archive');
  res.setHeader('Content-Disposition', 'attachment; filename="Fotos-Salve.apk"');
  return res.sendFile(p);
});

// ---------- Static frontend ----------

// ---------- Admin setup page (hidden) ----------
app.get('/admin/setup', (_req, res) => {
  res.type('html').send(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Setup Armazenamento - Fotos Salve</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1115;color:#eef2ff;margin:0;padding:32px;}
    .wrap{max-width:720px;margin:0 auto;}
    .card{background:#171a21;border:1px solid #2a3140;border-radius:16px;padding:24px;box-shadow:0 10px 30px rgba(0,0,0,.25)}
    h1{margin:0 0 8px;font-size:28px} p{color:#aab3c5;line-height:1.5}
    label{display:block;margin:14px 0 6px;color:#dbe3f5;font-size:14px}
    input{width:100%;padding:12px 14px;border-radius:10px;border:1px solid #333b4d;background:#0f131a;color:#fff;box-sizing:border-box}
    .row{display:flex;gap:10px;flex-wrap:wrap;margin-top:14px}
    button{padding:11px 16px;border-radius:10px;border:0;background:#8f96ff;color:#0b1020;font-weight:700;cursor:pointer}
    button.sec{background:#262c38;color:#eef2ff;border:1px solid #394152}
    button:disabled{opacity:.6;cursor:not-allowed}
    .status{margin-top:16px;padding:12px 14px;border-radius:10px;background:#10141b;border:1px solid #2a3140;white-space:pre-wrap}
    .ok{color:#7ee2a8} .bad{color:#ff9b9b} .warn{color:#ffd37a}
    .muted{font-size:12px;color:#8f98aa;margin-top:10px}
    code{background:#0d1016;padding:2px 6px;border-radius:6px}
  </style>
</head>
<body>
  <div class="wrap">
    <div class="card">
      <h1>Setup do armazenamento</h1>
      <p>Página interna para conectar a conta do Telegram que vai receber os uploads do app. Os usuários finais <strong>não</strong> veem isso.</p>
      <label>Chave admin (ADMIN_KEY do .env)</label>
      <input id="key" type="password" placeholder="Cole a ADMIN_KEY" />
      <div class="row">
        <button id="btnStatus" class="sec">Ver status</button>
        <button id="btnSend">Enviar código</button>
      </div>
      <label>Código recebido no Telegram/SMS</label>
      <input id="code" type="text" placeholder="Ex: 12345" />
      <div class="row">
        <button id="btnCode">Confirmar código</button>
      </div>
      <label>Senha 2FA (somente se pedir)</label>
      <input id="password" type="password" placeholder="Senha de verificação em duas etapas" />
      <div class="row">
        <button id="btnPass">Confirmar 2FA</button>
        <button id="btnLogout" class="sec">Desconectar sessão</button>
      </div>
      <div id="out" class="status">Aguardando ação...</div>
      <p class="muted">Depois de conectar, o status deve mostrar <code>connected: true</code>. A sessão fica salva em <code>data/telegram-session.json</code>.</p>
    </div>
  </div>
<script>
  const out = document.getElementById('out');
  const keyEl = document.getElementById('key');
  keyEl.value = new URL(location.href).searchParams.get('key') || localStorage.getItem('fs_admin_key') || '';
  const saveKey = () => localStorage.setItem('fs_admin_key', keyEl.value.trim());
  function headers(json=true){
    saveKey();
    const h = { 'x-admin-key': keyEl.value.trim() };
    if(json) h['Content-Type'] = 'application/json';
    return h;
  }
  function show(label, data, cls=''){
    out.className = 'status ' + cls;
    out.textContent = label + "\n" + (typeof data === 'string' ? data : JSON.stringify(data, null, 2));
  }
  async function call(method, url, body){
    const res = await fetch(url, { method, headers: headers(!!body), body: body ? JSON.stringify(body) : undefined });
    const data = await res.json().catch(()=>({}));
    if(!res.ok) throw Object.assign(new Error(data.error || ('Erro ' + res.status)), { data });
    return data;
  }
  document.getElementById('btnStatus').onclick = async () => {
    try { show('Status:', await call('GET','/api/admin/telegram/status'), ''); }
    catch(e){ show('Erro:', e.data || e.message, 'bad'); }
  };
  document.getElementById('btnSend').onclick = async (e) => {
    e.target.disabled = true;
    try { show('Código enviado:', await call('POST','/api/admin/telegram/send-code', {}), 'ok'); }
    catch(e){ show('Erro:', e.data || e.message, 'bad'); }
    finally { e.target.disabled = false; }
  };
  document.getElementById('btnCode').onclick = async () => {
    try {
      const code = document.getElementById('code').value.trim();
      const r = await call('POST','/api/admin/telegram/confirm-code', { code });
      if (r.needsPassword || r.status === '2fa') show('2FA necessária:', r, 'warn');
      else show('Conectado:', r, 'ok');
    } catch(e){ show('Erro:', e.data || e.message, 'bad'); }
  };
  document.getElementById('btnPass').onclick = async () => {
    try {
      const password = document.getElementById('password').value;
      const r = await call('POST','/api/admin/telegram/confirm-password', { password });
      show('Conectado:', r, 'ok');
    } catch(e){ show('Erro:', e.data || e.message, 'bad'); }
  };
  document.getElementById('btnLogout').onclick = async () => {
    try { show('Sessão desconectada:', await call('POST','/api/admin/telegram/logout', {}), 'warn'); }
    catch(e){ show('Erro:', e.data || e.message, 'bad'); }
  };
  if (keyEl.value.trim()) document.getElementById('btnStatus').click();
</script>
</body>
</html>`);
});

const distDir = path.join(process.cwd(), 'dist');
if (fs.existsSync(distDir)) {
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/admin')) return next();
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

app.use((err, _req, res, _next) => {
  console.error('[api error]', err?.message || err);
  const status = err.status || 500;
  res.status(status).json({ error: err.message || 'Erro interno do servidor.' });
});

process.on('uncaughtException', (err) => console.error('[uncaughtException]', err));
process.on('unhandledRejection', (reason) => console.error('[unhandledRejection]', reason));

async function start() {
  try {
    const db = await initDb();
    console.log(`[db] Modo: ${db.mode === 'postgres' ? 'PostgreSQL (persistente) ✅' : 'JSON local ⚠️ (dados podem ser perdidos em restart/deploy). Defina DATABASE_URL para persistir.'}`);
  } catch (err) {
    console.error('[db] Falha ao inicializar banco:', err?.message || err);
    if (String(process.env.DATABASE_URL || '').trim()) {
      console.error('[db] DATABASE_URL está definida, mas a conexão/migração falhou. Corrija a URL/SSL antes de usar em produção.');
      process.exit(1);
    }
    console.warn('[db] Seguindo com JSON local (não recomendado para produção).');
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Fotos Salve API rodando em http://localhost:${PORT}`);
    console.log(`Setup interno: http://localhost:${PORT}/admin/setup`);
  });
  server.on('error', (err) => {
    console.error('[server error]', err);
    process.exit(1);
  });
}

start();

