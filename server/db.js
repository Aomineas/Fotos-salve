import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'db.json');
const EMPTY = { users: [], media: [] };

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

export function getUserByEmail(email) {
  const db = load();
  return db.users.find(u => u.email.toLowerCase() === String(email).toLowerCase()) || null;
}
export function getUserById(id) {
  const db = load();
  return db.users.find(u => u.id === id) || null;
}
export function createUser({ name, email, passwordHash }) {
  const db = load();
  const user = { id: uid('usr_'), name: name.trim(), email: email.trim().toLowerCase(), passwordHash, createdAt: nowISO() };
  db.users.push(user);
  save(db);
  return user;
}
export function updateUser(id, patch) {
  const db = load();
  const idx = db.users.findIndex(u => u.id === id);
  if (idx === -1) return null;
  db.users[idx] = { ...db.users[idx], ...patch };
  save(db);
  return db.users[idx];
}

export function listMedia(userId) {
  const db = load();
  return db.media.filter(m => m.userId === userId).sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
}
export function getMediaById(userId, id) {
  const db = load();
  return db.media.find(m => m.userId === userId && m.id === id) || null;
}
export function insertMedia(item) {
  const db = load();
  db.media.push(item);
  save(db);
  return item;
}
export function deleteMedia(userId, id) {
  const db = load();
  const before = db.media.length;
  db.media = db.media.filter(m => !(m.userId === userId && m.id === id));
  if (db.media.length !== before) save(db);
  return db.media.length !== before;
}
export function getStats(userId) {
  const items = listMedia(userId);
  const photos = items.filter(i => i.kind === 'photo');
  const videos = items.filter(i => i.kind === 'video');
  return { photosCount: photos.length, videosCount: videos.length, totalCount: items.length, totalBytes: items.reduce((s, i) => s + (Number(i.size) || 0), 0) };
}
