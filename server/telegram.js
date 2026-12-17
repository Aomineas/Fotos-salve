import fs from 'node:fs';
import path from 'node:path';
import { TelegramClient, Api } from 'telegram';
import { StringSession } from 'telegram/sessions/index.js';
import { CustomFile } from 'telegram/client/uploads.js';

const DATA_DIR = path.join(process.cwd(), 'data');
const SESSION_FILE = path.join(DATA_DIR, 'telegram-session.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
}

function readSession() {
  try {
    if (fs.existsSync(SESSION_FILE)) {
      const data = JSON.parse(fs.readFileSync(SESSION_FILE, 'utf-8'));
      return String(data.session || '');
    }
  } catch { /* ignore */ }
  return String(process.env.TELEGRAM_SESSION || '');
}

function writeSession(session) {
  ensureDataDir();
  fs.writeFileSync(SESSION_FILE, JSON.stringify({ session: String(session || ''), updatedAt: new Date().toISOString() }, null, 2));
}

function clearSession() {
  try { if (fs.existsSync(SESSION_FILE)) fs.unlinkSync(SESSION_FILE); } catch { /* ignore */ }
}

function getConfig() {
  const apiId = Number(process.env.TELEGRAM_API_ID || 0);
  const apiHash = String(process.env.TELEGRAM_API_HASH || '').trim();
  const phone = String(process.env.TELEGRAM_PHONE || '').trim();
  return { apiId, apiHash, phone };
}

function hasConfig() {
  const { apiId, apiHash, phone } = getConfig();
  return Boolean(apiId && apiHash && phone);
}

let client = null;
let connecting = null;
let pendingLogin = null; // { phone, phoneCodeHash, apiId, apiHash }

async function buildClient(sessionStr = '') {
  const { apiId, apiHash } = getConfig();
  if (!apiId || !apiHash) throw Object.assign(new Error('Armazenamento em nuvem não configurado no servidor.'), { status: 500 });
  const c = new TelegramClient(new StringSession(sessionStr || ''), apiId, apiHash, {
    connectionRetries: 5,
    useWSS: false,
    baseLogger: undefined,
  });
  // silence noisy logs
  try { c.setLogLevel?.('none'); } catch { /* ignore */ }
  return c;
}

export async function getClient() {
  if (client) return client;
  if (connecting) return connecting;
  connecting = (async () => {
    const sessionStr = readSession();
    if (!hasConfig()) { connecting = null; return null; }
    const c = await buildClient(sessionStr);
    await c.connect();
    const authorized = await c.checkAuthorization().catch(() => false);
    if (!authorized) {
      // keep client for potential login flow but don't mark as ready
      client = c;
      connecting = null;
      return c;
    }
    client = c;
    // persist session (may be refreshed)
    try { writeSession(c.session.save()); } catch { /* ignore */ }
    connecting = null;
    return c;
  })();
  try {
    return await connecting;
  } finally {
    connecting = null;
  }
}

async function getAuthorizedClient() {
  const c = await getClient();
  if (!c) throw Object.assign(new Error('Armazenamento em nuvem não configurado no servidor.'), { status: 503 });
  const ok = await c.checkAuthorization().catch(() => false);
  if (!ok) throw Object.assign(new Error('Armazenamento em nuvem temporariamente indisponível. Tente novamente em instantes.'), { status: 503 });
  return c;
}

export async function getStorageStatus() {
  const cfg = getConfig();
  const configured = hasConfig();
  let connected = false;
  let accountName = '';
  let phone = cfg.phone ? maskPhone(cfg.phone) : '';
  if (configured) {
    try {
      const c = await getClient();
      if (c) {
        connected = await c.checkAuthorization().catch(() => false);
        if (connected) {
          const me = await c.getMe().catch(() => null);
          if (me) accountName = [me.firstName, me.lastName].filter(Boolean).join(' ') || me.username || '';
          try { writeSession(c.session.save()); } catch { /* ignore */ }
        }
      }
    } catch {
      connected = false;
    }
  }
  return {
    configured,
    connected,
    ready: connected,
    hasSession: Boolean(readSession()),
    accountName,
    phone,
    // never expose apiHash/session
  };
}

function maskPhone(phone) {
  const p = String(phone || '');
  if (p.length < 6) return p;
  return p.slice(0, 4) + '****' + p.slice(-2);
}

export async function sendLoginCode() {
  const { apiId, apiHash, phone } = getConfig();
  if (!apiId || !apiHash || !phone) {
    throw Object.assign(new Error('Defina TELEGRAM_API_ID, TELEGRAM_API_HASH e TELEGRAM_PHONE no .env do servidor.'), { status: 400 });
  }
  const c = await getClient() || await buildClient(readSession());
  if (!c.connected) await c.connect();
  client = c;
  const result = await c.invoke(new Api.auth.SendCode({
    phoneNumber: phone,
    apiId,
    apiHash,
    settings: new Api.CodeSettings({}),
  }));
  pendingLogin = { phone, phoneCodeHash: result.phoneCodeHash, apiId, apiHash };
  return { ok: true, phone: maskPhone(phone), codeType: result.code?.className || 'sent', message: 'Código enviado para o Telegram/SMS.' };
}

export async function signInWithCode(code, password) {
  const { apiId, apiHash, phone } = getConfig();
  if (!pendingLogin?.phoneCodeHash) {
    // try to recover by sending code first? no, need hash
    throw Object.assign(new Error('Nenhum código pendente. Envie o código primeiro.'), { status: 400 });
  }
  const c = client || await getClient();
  if (!c) throw Object.assign(new Error('Cliente de armazenamento não inicializado.'), { status: 500 });
  if (!c.connected) await c.connect();

  try {
    await c.invoke(new Api.auth.SignIn({
      phoneNumber: pendingLogin.phone || phone,
      phoneCodeHash: pendingLogin.phoneCodeHash,
      phoneCode: String(code || '').trim(),
    }));
  } catch (e) {
    const msg = String(e?.errorMessage || e?.message || '');
    if (msg.includes('SESSION_PASSWORD_NEEDED')) {
      if (!password) {
        return { ok: false, needsPassword: true, status: '2fa', message: 'Esta conta possui verificação em duas etapas (2FA). Informe a senha e confirme.' };
      }
      await signInPassword(c, String(password));
    } else if (msg.includes('PHONE_CODE_INVALID')) {
      throw Object.assign(new Error('Código inválido. Verifique e tente novamente.'), { status: 400 });
    } else if (msg.includes('PHONE_CODE_EXPIRED')) {
      pendingLogin = null;
      throw Object.assign(new Error('Código expirado. Envie um novo código.'), { status: 400 });
    } else if (msg.includes('PASSWORD_HASH_INVALID')) {
      throw Object.assign(new Error('Senha 2FA incorreta.'), { status: 400 });
    } else {
      throw Object.assign(new Error(`Falha na conexão do armazenamento: ${msg || 'erro desconhecido'}`), { status: 400 });
    }
  }

  // If we got here but 2FA still needed (rare path), try password
  const authorized = await c.checkAuthorization().catch(() => false);
  if (!authorized) {
    if (password) {
      await signInPassword(c, String(password));
    } else {
      return { ok: false, needsPassword: true, error: 'Senha 2FA necessária.' };
    }
  }

  pendingLogin = null;
  const session = c.session.save();
  writeSession(session);
  const me = await c.getMe().catch(() => null);
  const accountName = me ? ([me.firstName, me.lastName].filter(Boolean).join(' ') || me.username || 'Conta conectada') : 'Conta conectada';
  return { ok: true, connected: true, accountName };
}

async function signInPassword(c, password) {
  // GramJS 2.x: computeCheck from telegram/Password.js
  const mod = await import('telegram/Password.js');
  const pwd = await c.invoke(new Api.account.GetPassword());
  const srp = await mod.computeCheck(pwd, password);
  await c.invoke(new Api.auth.CheckPassword({ password: srp }));
}

export async function disconnectStorage() {
  try {
    const c = await getClient();
    if (c) {
      try { await c.invoke(new Api.auth.LogOut()); } catch { /* ignore */ }
      try { await c.disconnect(); } catch { /* ignore */ }
    }
  } finally {
    client = null;
    connecting = null;
    pendingLogin = null;
    clearSession();
  }
  return { ok: true };
}

export async function sendMedia({ fileBuffer, fileName, mimeType, caption }) {
  const c = await getAuthorizedClient();
  const buffer = Buffer.isBuffer(fileBuffer) ? fileBuffer : Buffer.from(fileBuffer);
  const name = fileName || 'arquivo';
  const file = new CustomFile(name, buffer.length, '', buffer);

  const msg = await c.sendFile('me', {
    file,
    caption: (caption || name).slice(0, 1024),
    forceDocument: true,
    workers: 1,
  });

  const doc = msg.document || (msg.media?.document) || null;
  const size = doc?.size ? Number(doc.size) : (Buffer.isBuffer(fileBuffer) ? fileBuffer.length : 0);
  const outMime = doc?.mimeType || mimeType || 'application/octet-stream';
  const outName = (doc?.attributes || []).find(a => a?.fileName)?.fileName || fileName;

  return {
    messageId: msg.id,
    fileId: String(msg.id), // for MTProto we use messageId as reference
    fileName: outName || fileName,
    mimeType: outMime,
    size,
    thumbFileId: null,
  };
}

export async function fetchTelegramFileStream(itemOrId) {
  const c = await getAuthorizedClient();
  const messageId = typeof itemOrId === 'object' ? (itemOrId?.storage?.messageId ?? itemOrId?.messageId) : itemOrId;
  const id = Number(messageId);
  if (!id) throw Object.assign(new Error('ID de mensagem inválido.'), { status: 400 });
  const msgs = await c.getMessages('me', { ids: [id] });
  const msg = msgs?.[0];
  if (!msg || !msg.media) throw Object.assign(new Error('Arquivo não encontrado no armazenamento.'), { status: 404 });

  // Download to buffer (safe for typical media; MTProto allows larger but we cap at upload limit)
  const buf = await c.downloadMedia(msg, { workers: 1 });
  if (!buf) throw Object.assign(new Error('Falha ao baixar arquivo do armazenamento.'), { status: 502 });
  const buffer = Buffer.isBuffer(buf) ? buf : Buffer.from(buf);

  // Determine mime/name
  const doc = msg.document || msg.media?.document || null;
  const mimeType = doc?.mimeType || 'application/octet-stream';
  const fileName = (doc?.attributes || []).find(a => a?.fileName)?.fileName || 'arquivo';

  return { buffer, mimeType, fileName, size: buffer.length };
}

export async function deleteTelegramMessage(itemOrId) {
  try {
    const c = await getAuthorizedClient();
    const messageId = typeof itemOrId === 'object' ? (itemOrId?.storage?.messageId ?? itemOrId?.messageId) : itemOrId;
    const id = Number(messageId);
    if (!id) return false;
    await c.deleteMessages('me', [id], { revoke: true });
    return true;
  } catch {
    return false;
  }
}




export async function isStorageReady() {
  const status = await getStorageStatus();
  return Boolean(status.connected);
}

// Aliases for server/index.js
export const sendCode = sendLoginCode;
export async function confirmCode(code) {
  return signInWithCode(code);
}
export async function confirmPassword(password) {
  // when 2FA is needed after code, we call signInWithCode again with empty code is wrong;
  // but our signInWithCode handles password during the same flow. We need a dedicated path.
  if (!client) await getClient();
  const c = client;
  if (!c) throw Object.assign(new Error('Cliente de armazenamento não inicializado.'), { status: 500 });
  if (!c.connected) await c.connect();
  await signInPassword(c, String(password));
  const authorized = await c.checkAuthorization().catch(() => false);
  if (!authorized) throw Object.assign(new Error('Não foi possível concluir o login.'), { status: 400 });
  pendingLogin = null;
  const session = c.session.save();
  writeSession(session);
  const me = await c.getMe().catch(() => null);
  const accountName = me ? ([me.firstName, me.lastName].filter(Boolean).join(' ') || me.username || 'Conta conectada') : 'Conta conectada';
  return { ok: true, status: 'ok', connected: true, accountName, message: 'Conectado com sucesso.' };
}
export const logoutStorage = disconnectStorage;

