import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { getUserById } from './db.js';

const JWT_SECRET = process.env.JWT_SECRET || 'fotos-salve-dev-secret-change-me';
const TOKEN_TTL = '30d';

export function hashPassword(password) {
  return bcrypt.hashSync(password, 10);
}

export function verifyPassword(password, hash) {
  return bcrypt.compareSync(password, hash);
}

export function signToken(user) {
  return jwt.sign({ sub: user.id, email: user.email }, JWT_SECRET, { expiresIn: TOKEN_TTL });
}

export async function authRequired(req, res, next) {
  const header = String(req.headers.authorization || '');
  const qToken = req.query?.token ? String(req.query.token) : null;
  const token = header.startsWith('Bearer ') ? header.slice(7) : qToken;
  if (!token) return res.status(401).json({ error: 'Não autenticado.' });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const user = await getUserById(payload.sub);
    if (!user) return res.status(401).json({ error: 'Sessão inválida.' });
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: 'Sessão expirada. Faça login novamente.' });
  }
}

export function publicUser(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    picture: user.picture || null,
  };
}

