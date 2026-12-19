import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { authRequired, hashPassword, publicUser, signToken, verifyPassword } from './auth.js';
import { createUser, deleteMedia, getMediaById, getStats, getUserByEmail, getUserByGoogleId, insertMedia, listMedia, nowISO, uid, updateUser, isUsingPostgres, initDb } from './db.js';
import { deleteTelegramMessage, fetchTelegramFileStream, getStorageStatus, isStorageReady, sendCode, confirmCode, confirmPassword, sendMedia, logoutStorage } from './telegram.js';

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

app.get('/api/health', (_req, res) => res.json({ ok: true, name: 'Fotos Salve', ts: new Date().toISOString(), dbMode: isUsingPostgres() ? 'postgres' : 'json-local' }));

const APP_VERSION = String(process.env.APP_VERSION || '1.2.2');
const APP_VERSION_CODE = Number(process.env.APP_VERSION_CODE || 5);
const APP_APK_URL = String(process.env.APP_APK_URL || '').trim(); // optional absolute override

app.get('/api/public-config', (_req, res) => {
  const ids = googleClientIds();
  res.json({
    googleClientId: ids[0] || '',
    googleEnabled: ids.length > 0,
  });
});

app.get('/download', (req, res) => {
  const base = APP_APK_URL || `${req.protocol}://${req.get('host')}`;
  const apkUrl = APP_APK_URL || `${base}/downloads/Fotos-Salve.apk`;
  return res.redirect(302, apkUrl);
});

app.get('/api/app-version', (req, res) => {
  const base = APP_APK_URL || `${req.protocol}://${req.get('host')}`;
  const apkUrl = APP_APK_URL || `${base}/downloads/Fotos-Salve.apk`;
  res.json({
    version: APP_VERSION,
    versionCode: APP_VERSION_CODE,
    apkUrl,
    notes: 'Correção: login com Google mais confiável + opção de verificar atualização na tela de login.',
    required: false,
    minSupportedCode: 1,
  });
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
  const token = signToken(user);
  res.json({ token, user: publicUser(user) });
}));

app.post('/api/auth/google', authLimiter, asyncHandler(async (req, res) => {
  const { credential } = req.body || {};
  if (!credential) return res.status(400).json({ error: 'Credencial do Google ausente.' });
  const g = await verifyGoogleCredential(credential);

  let user = await getUserByGoogleId(g.googleId);
  if (!user) {
    const byEmail = await getUserByEmail(g.email);
    if (byEmail) {
      user = await updateUser(byEmail.id, {
        googleId: g.googleId,
        avatarUrl: byEmail.avatarUrl || g.picture,
        // mantém nome/senha existentes
      });
    } else {
      user = await createUser({
        name: g.name,
        email: g.email,
        passwordHash: null,
        googleId: g.googleId,
        avatarUrl: g.picture,
      });
    }
  } else {
    // Atualiza avatar/nome se vierem vazios
    const patch = {};
    if (!user.avatarUrl && g.picture) patch.avatarUrl = g.picture;
    if ((!user.name || user.name === 'Usuário') && g.name) patch.name = g.name;
    if (Object.keys(patch).length) user = await updateUser(user.id, patch);
  }

  const token = signToken(user);
  res.json({ token, user: publicUser(user) });
}));

app.get('/api/auth/me', authRequired, asyncHandler(async (req, res) => {
  const storage = await getStorageStatus().catch(() => ({ ready: false }));
  res.json({ user: req.authUser, storage: { ready: !!storage.ready, self: storage.self || null } });
}));

app.patch('/api/auth/profile', authRequired, asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim();
  if (name.length < 2) return res.status(400).json({ error: 'Nome muito curto.' });
  const updated = await updateUser(req.authUser.id, { name });
  res.json({ user: publicUser(updated) });
}));

// ---------- Storage (admin / internal) ----------
app.get('/api/admin/telegram/status', requireAdmin, asyncHandler(async (_req, res) => {
  const status = await getStorageStatus();
  res.json(status);
}));

app.post('/api/admin/telegram/send-code', requireAdmin, actionLimiter, asyncHandler(async (_req, res) => {
  const r = await sendCode();
  res.json(r);
}));

app.post('/api/admin/telegram/confirm-code', requireAdmin, actionLimiter, asyncHandler(async (req, res) => {
  const code = String(req.body?.code || '').trim();
  if (!code) return res.status(400).json({ error: 'Informe o código.' });
  const r = await confirmCode(code);
  res.json(r);
}));

app.post('/api/admin/telegram/confirm-password', requireAdmin, actionLimiter, asyncHandler(async (req, res) => {
  const password = String(req.body?.password || '');
  if (!password) return res.status(400).json({ error: 'Informe a senha 2FA.' });
  const r = await confirmPassword(password);
  res.json(r);
}));

app.post('/api/admin/telegram/logout', requireAdmin, actionLimiter, asyncHandler(async (_req, res) => {
  await logoutStorage();
  res.json({ ok: true });
}));

// ---------- Stats ----------
app.get('/api/stats', authRequired, asyncHandler(async (req, res) => {
  res.json(await getStats(req.authUser.id));
}));

// ---------- Media ----------
app.get('/api/media', authRequired, asyncHandler(async (req, res) => {
  const kind = req.query.kind === 'video' ? 'video' : (req.query.kind === 'photo' ? 'photo' : null);
  const items = await listMedia(req.authUser.id, kind);
  res.json({ items, stats: await getStats(req.authUser.id) });
}));

app.post('/api/media/upload', authRequired, actionLimiter, upload.single('file'), asyncHandler(async (req, res) => {
  if (!(await isStorageReady())) {
    return res.status(503).json({ error: 'Armazenamento interno não conectado. Abra /admin/setup e conecte o Telegram.' });
  }
  const file = req.file;
  if (!file) return res.status(400).json({ error: 'Nenhum arquivo enviado.' });
  const mime = file.mimetype || 'application/octet-stream';
  const kind = kindFromMime(mime);
  if (!mime.startsWith('image/') && !mime.startsWith('video/')) {
    return res.status(400).json({ error: 'Apenas fotos e vídeos são permitidos.' });
  }

  const used = await getUserUsedBytes(req.authUser.id);
  const size = Number(file.size || 0);
  if ((used + size) > USER_QUOTA_BYTES) {
    const remaining = Math.max(0, USER_QUOTA_BYTES - used);
    const remainingMb = (remaining / (1024 * 1024)).toFixed(1);
    const limitGb = (USER_QUOTA_BYTES / (1024 * 1024 * 1024)).toFixed(0);
    return res.status(413).json({ error: `Limite de ${limitGb} GB atingido. Espaço restante: ${remainingMb} MB.` });
  }

  const tg = await sendMedia({
    buffer: file.buffer,
    filename: safeName(file.originalname),
    mimeType: mime,
    caption: `Fotos Salve • ${req.authUser.email} • ${kind} • ${safeName(file.originalname)}`,
  });

  const item = {
    id: uid(),
    userId: req.authUser.id,
    kind,
    name: safeName(file.originalname),
    mimeType: mime,
    size: Number(file.size || 0),
    createdAt: nowISO(),
    storage: {
      provider: 'telegram',
      messageId: tg.messageId,
      fileId: tg.fileId || null,
      fileUniqueId: tg.fileUniqueId || null,
      chat: tg.chat || 'me',
    },
  };
  await insertMedia(item);
  res.status(201).json({ item });
}));

async function streamMediaToResponse(req, res, mediaId, { download = false } = {}) {
  const item = await getMediaById(mediaId);
  if (!item || item.userId !== req.authUser.id) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  if (!item.storage?.messageId) return res.status(500).json({ error: 'Metadados de armazenamento inválidos.' });
  if (!(await isStorageReady())) return res.status(503).json({ error: 'Armazenamento interno não conectado.' });

  const tg = await fetchTelegramFileStream({ messageId: item.storage.messageId, fileId: item.storage.fileId });
  const total = tg.total || item.size || 0;
  const type = tg.mimeType || item.mimeType || 'application/octet-stream';
  const range = req.headers.range;

  const inlineName = safeName(item.name || 'arquivo');
  const dispositionType = download ? 'attachment' : 'inline';
  const disposition = `${dispositionType}; filename*=UTF-8''${encodeURIComponent(inlineName)}`;

  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', type);
  res.setHeader('Content-Disposition', disposition);
  res.setHeader('Cache-Control', 'private, max-age=3600');

  if (range && total) {
    const m = /^bytes=(\d+)-(\d*)$/i.exec(String(range).trim());
    if (m) {
      const start = Number(m[1]);
      const end = m[2] ? Math.min(Number(m[2]), total - 1) : (total - 1);
      if (!Number.isNaN(start) && !Number.isNaN(end) && start <= end) {
        res.status(206);
        res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
        res.setHeader('Content-Length', String(end - start + 1));
        tg.stream.pipe(res);
        return;
      }
    }
  }

  if (total) res.setHeader('Content-Length', String(total));
  res.status(200);
  tg.stream.pipe(res);
}

app.get('/api/media/:id/file', authRequired, asyncHandler(async (req, res) => {
  await streamMediaToResponse(req, res, req.params.id, { download: false });
}));

app.get('/api/media/:id/download', authRequired, asyncHandler(async (req, res) => {
  await streamMediaToResponse(req, res, req.params.id, { download: true });
}));

app.delete('/api/media/:id', authRequired, actionLimiter, asyncHandler(async (req, res) => {
  const item = await getMediaById(req.params.id);
  if (!item || item.userId !== req.authUser.id) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  try {
    if (item.storage?.messageId && await isStorageReady()) {
      await deleteTelegramMessage(item.storage.messageId);
    }
  } catch (err) {
    console.warn('[delete telegram message] falhou:', err?.message || err);
  }
  await deleteMedia(item.id, req.authUser.id);
  res.json({ ok: true });
}));

// ---------- Admin page (setup only) ----------
app.get('/admin/setup', (req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Setup Interno - Fotos Salve</title>
  <style>
    body{font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0b1220;color:#e5e7eb;margin:0;padding:24px}
    .card{max-width:760px;margin:0 auto;background:#111827;border:1px solid #263042;border-radius:16px;padding:20px}
    h1{margin:0 0 8px;font-size:24px}
    p{color:#9ca3af;line-height:1.45}
    .row{display:flex;gap:10px;flex-wrap:wrap;margin:10px 0}
    input{flex:1;min-width:180px;padding:12px;border-radius:10px;border:1px solid #334155;background:#0b1220;color:#fff}
    button{padding:12px 14px;border-radius:10px;border:0;background:#2563eb;color:#fff;font-weight:700;cursor:pointer}
    button.sec{background:#334155}
    .status{padding:12px;border-radius:10px;background:#0b1220;border:1px solid #334155;white-space:pre-wrap}
    .ok{color:#86efac}.warn{color:#fcd34d}.bad{color:#fca5a5}
    code{background:#0b1220;padding:2px 6px;border-radius:6px}
    a{color:#93c5fd}
  </style>
</head>
<body>
  <div class="card">
    <h1>Setup Interno do Armazenamento (Telegram)</h1>
    <p>Esta página é <strong>somente para o dono</strong>. Os usuários do app não veem nada disso. Conecte sua conta uma vez para habilitar os uploads.</p>
    <div class="row">
      <input id="key" placeholder="ADMIN_KEY (se configurada)" />
      <button id="btnStatus" class="sec">Ver status</button>
    </div>
    <div class="row">
      <button id="btnSend">Enviar código</button>
      <input id="code" placeholder="Código recebido no Telegram" />
      <button id="btnCode" class="sec">Confirmar código</button>
    </div>
    <div class="row">
      <input id="password" type="password" placeholder="Senha 2FA (se pedir)" />
      <button id="btnPass">Confirmar 2FA</button>
      <button id="btnLogout" class="sec">Desconectar sessão</button>
    </div>
    <div id="out" class="status">Aguardando ação...</div>
    <p class="muted">Depois de conectar, o status deve mostrar <code>connected: true</code>. A sessão fica salva em <code>data/telegram-session.json</code>.</p>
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
