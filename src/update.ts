import { getApiBase } from './api';

export const APP_VERSION = '1.5.1';
export const APP_VERSION_CODE = 12;
const DISMISS_KEY = 'fotos-salve-dismiss-update';

export interface UpdateInfo {
  version: string;
  versionCode?: number;
  apkUrl: string;
  notes?: string;
  required?: boolean;
}

function cmp(a: string, b: string) {
  const pa = a.split('.').map(n => parseInt(n, 10) || 0);
  const pb = b.split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return 1;
    if (da < db) return -1;
  }
  return 0;
}

export function isNewer(info: Pick<UpdateInfo, 'version' | 'versionCode'>): boolean {
  const remoteCode = Number(info.versionCode || 0);
  return remoteCode > 0 ? remoteCode > APP_VERSION_CODE : cmp(String(info.version), APP_VERSION) > 0;
}

export function getDismissedVersion(): string | null {
  try { return localStorage.getItem(DISMISS_KEY); } catch { return null; }
}
export function dismissVersion(version: string) {
  try { localStorage.setItem(DISMISS_KEY, String(version)); } catch {}
}
export function clearDismissedVersion() {
  try { localStorage.removeItem(DISMISS_KEY); } catch {}
}

export async function checkForUpdate(opts?: { force?: boolean }): Promise<{ update: UpdateInfo | null; latest: boolean; error?: string }> {
  try {
    const base = getApiBase();
    const url = (base ? base : '') + '/api/app-version?_=' + Date.now();
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) return { update: null, latest: false, error: 'Não foi possível verificar atualização.' };
    const data = await res.json();
    if (!data?.version) return { update: null, latest: false, error: 'Resposta de versão inválida.' };
    const info: UpdateInfo = {
      version: String(data.version),
      versionCode: Number(data.versionCode || 0),
      apkUrl: String(data.apkUrl || ''),
      notes: data.notes ? String(data.notes) : undefined,
      required: !!data.required,
    };
    if (!info.apkUrl) return { update: null, latest: false, error: 'URL de atualização não configurada.' };
    const newer = isNewer(info);
    if (!newer) return { update: null, latest: true };
    if (!opts?.force && !info.required && getDismissedVersion() === info.version) {
      return { update: null, latest: false }; // dismissed silently
    }
    return { update: info, latest: false };
  } catch {
    return { update: null, latest: false, error: 'Sem conexão para verificar atualização.' };
  }
}
