import type { MediaItem, Stats, User } from './types';

const TOKEN_KEY = 'fotos-salve-token';

// URL pública padrão do backend (sempre automática).
// Se o endereço mudar, altere aqui ou defina VITE_API_BASE no build.
const DEFAULT_PUBLIC_API = 'https://fotos-salve.onrender.com';

function normalizeBase(v: string) {
  return (v || '').trim().replace(/\/+$/, '');
}

const ENV_BASE = normalizeBase((import.meta as any).env?.VITE_API_BASE || '');

export function isNativeApp() {
  const w = window as any;
  return !!(w.Capacitor?.isNativePlatform?.() || location.protocol === 'capacitor:' || location.protocol === 'file:');
}

function defaultBase() {
  if (ENV_BASE) return ENV_BASE;
  // App nativo (APK) precisa da URL pública do backend.
  if (isNativeApp()) return DEFAULT_PUBLIC_API;
  // Web: mesma origem (/api). Funciona no Vite (proxy) e no deploy único (site+API juntos).
  return '';
}

// Sempre automático (configuração manual removida).
const runtimeBase = defaultBase();

// Limpa override antigo salvo (evita apontar para servidor errado).
try { localStorage.removeItem('fotos-salve-api-base'); } catch {}

export function getApiBase() { return runtimeBase; }
export function getDefaultApiBase() { return defaultBase(); }
export function setApiBase(_url: string) { /* no-op: servidor fixo/automático */ void _url; }
export function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
export function setToken(token: string) { localStorage.setItem(TOKEN_KEY, token); }
export function clearToken() { localStorage.removeItem(TOKEN_KEY); }

function apiUrl(path: string) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${runtimeBase}${path}`;
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers = new Headers(options.headers || {});
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  if (!isForm && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  // Evita a p�gina de aviso do localtunnel quando o backend est� publicado via t�nel.
  if (runtimeBase.includes('loca.lt')) headers.set('bypass-tunnel-reminder', 'true');
  let res: Response;
  try {
    res = await fetch(apiUrl(path), { ...options, headers });
  } catch {
    // retry once (Render cold start / rede móvel instável)
    await new Promise(r => setTimeout(r, 1500));
    try {
      res = await fetch(apiUrl(path), { ...options, headers });
    } catch {
      throw new Error('Falha de conexão com o servidor. Verifique sua internet e tente novamente.');
    }
  }
  const isJson = (res.headers.get('content-type') || '').includes('application/json');
  const data = isJson ? await res.json().catch(() => ({})) : await res.text();
  if (!res.ok) {
    const msg = (data && typeof data === 'object' && 'error' in (data as any) && (data as any).error) || `Erro (${res.status})`;
    const err: any = new Error(String(msg));
    err.status = res.status;
    throw err;
  }
  return data as T;
}

export const api = {
  getPublicConfig: () => request<{ googleClientId: string; googleEnabled: boolean }>('/api/public-config'),
  register: (name: string, email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/register', { method: 'POST', body: JSON.stringify({ name, email, password }) }),
  login: (email: string, password: string) =>
    request<{ token: string; user: User }>('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  googleLogin: (credential: string) =>
    request<{ token: string; user: User }>('/api/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }),
  me: () => request<{ user: User; storage: { ready: boolean } }>('/api/auth/me'),
  updateProfile: (name: string) =>
    request<{ user: User }>('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ name }) }),
  updateMe: (name: string) =>
    request<{ user: User }>('/api/auth/profile', { method: 'PATCH', body: JSON.stringify({ name }) }),
  logout: async () => { /* sessão é local (JWT); nada a invalidar no servidor */ },

  stats: () => request<Stats>('/api/stats'),
  getStats: () => request<Stats>('/api/stats'),
  listMedia: (kind?: 'photo' | 'video') => request<{ items: MediaItem[]; stats: Stats }>(`/api/media${kind ? `?kind=${kind}` : ''}`),

  upload: async (file: File, onProgress?: (pct: number) => void) => {
    const token = getToken();
    return new Promise<MediaItem>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('POST', apiUrl('/api/media/upload'));
      if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
      if (runtimeBase.includes('loca.lt')) xhr.setRequestHeader('bypass-tunnel-reminder', 'true');
      xhr.upload.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(Math.round((e.loaded / e.total) * 100)); };
      xhr.onerror = () => reject(new Error('Falha de rede durante o envio.'));
      xhr.onload = () => {
        try {
          const data = JSON.parse(xhr.responseText || '{}');
          if (xhr.status >= 200 && xhr.status < 300) resolve(data.item as MediaItem);
          else reject(new Error(data.error || `Erro (${xhr.status})`));
        } catch { reject(new Error('Resposta inválida do servidor.')); }
      };
      const form = new FormData();
      form.append('file', file);
      xhr.send(form);
    });
  },

  deleteMedia: (id: string) => request<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  deleteMany: async (ids: string[]) => {
    const unique = Array.from(new Set((ids || []).filter(Boolean))).slice(0, 50);
    let deleted = 0; const failed: string[] = [];
    // tenta rota em lote primeiro
    try {
      const r = await request<{ deleted: number; failed: string[]; total: number }>('/api/media/delete', { method: 'POST', body: JSON.stringify({ ids: unique }) });
      return { deleted: r.deleted || 0, failed: r.failed || [], total: r.total || unique.length };
    } catch {
      for (const id of unique) {
        try { await request<{ ok: boolean }>(`/api/media/${encodeURIComponent(id)}`, { method: 'DELETE' }); deleted++; }
        catch { failed.push(id); }
      }
      return { deleted, failed, total: unique.length };
    }
  },

  mediaFileUrl: (id: string) => {
    const token = getToken();
    const q = `token=${encodeURIComponent(token)}&bypass-tunnel-reminder=true`;
    return apiUrl(`/api/media/${encodeURIComponent(id)}/file?${q}`);
  },
  downloadUrl: (id: string) => {
    const token = getToken();
    const q = `token=${encodeURIComponent(token)}&bypass-tunnel-reminder=true`;
    return apiUrl(`/api/media/${encodeURIComponent(id)}/download?${q}`);
  },

  // Albums
  listAlbums: () => request<{ items: { id: string; name: string; createdAt: string; count: number; coverId?: string|null; coverKind?: string|null }[] }>('/api/albums'),
  createAlbum: (name: string, itemIds: string[] = []) => request<{ album: any }>('/api/albums', { method: 'POST', body: JSON.stringify({ name, itemIds }) }),
  getAlbum: (id: string) => request<{ album: any; items: MediaItem[] }>(`/api/albums/${encodeURIComponent(id)}`),
  renameAlbum: (id: string, name: string) => request<{ album: any }>(`/api/albums/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ name }) }),
  deleteAlbum: (id: string) => request<{ ok: boolean }>(`/api/albums/${encodeURIComponent(id)}`, { method: 'DELETE' }),
  addToAlbum: (id: string, itemIds: string[]) => request<{ ok: boolean; added: number }>(`/api/albums/${encodeURIComponent(id)}/items`, { method: 'POST', body: JSON.stringify({ itemIds }) }),
  removeFromAlbum: (id: string, itemIds: string[]) => request<{ ok: boolean }>(`/api/albums/${encodeURIComponent(id)}/items/remove`, { method: 'POST', body: JSON.stringify({ itemIds }) }),
};
