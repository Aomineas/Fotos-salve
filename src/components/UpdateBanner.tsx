import { useEffect, useState } from 'react';
import { getApiBase } from '../api';

const LOCAL_VERSION = '1.1.0';
const LOCAL_CODE = 2;
const DISMISS_KEY = 'fotos-salve-dismiss-update';

function cmp(a: string, b: string) {
  const pa = a.split('.').map(n => parseInt(n,10)||0);
  const pb = b.split('.').map(n => parseInt(n,10)||0);
  for (let i=0;i<Math.max(pa.length,pb.length);i++){ const da=pa[i]||0, db=pb[i]||0; if(da>db) return 1; if(da<db) return -1; }
  return 0;
}

export function UpdateBanner() {
  const [info, setInfo] = useState<{version:string;versionCode?:number;apkUrl:string;notes?:string;required?:boolean} | null>(null);
  const [show, setShow] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let dead = false;
    (async () => {
      try {
        const base = getApiBase();
        const url = (base ? base : '') + '/api/app-version?_=' + Date.now();
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) return;
        const data = await res.json();
        if (dead || !data?.version) return;
        const remoteCode = Number(data.versionCode || 0);
        const newer = remoteCode > 0 ? remoteCode > LOCAL_CODE : cmp(String(data.version), LOCAL_VERSION) > 0;
        if (!newer) return;
        const dismissed = localStorage.getItem(DISMISS_KEY);
        if (!data.required && dismissed === String(data.version)) return;
        setInfo(data);
        setShow(true);
      } catch { /* sem bloqueio se offline */ }
    })();
    return () => { dead = true; };
  }, []);

  if (!show || !info) return null;

  const onUpdate = () => {
    setDownloading(true);
    // dispara download pelo Download Manager do Android (sem abrir navegador)
    const url = info.apkUrl + (info.apkUrl.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(info.version);
    // cria um link e clica (mantém dentro do WebView / dispara download)
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Fotos-Salve.apk';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
    // fallback
    setTimeout(() => { if (downloading) window.location.href = url; }, 1200);
    setTimeout(() => setDownloading(false), 6000);
  };

  const onDismiss = () => {
    if (info && !info.required) localStorage.setItem(DISMISS_KEY, String(info.version));
    setShow(false);
  };

  return (
    <div className="update-overlay" role="dialog" aria-modal="true">
      <div className="update-modal">
        <div className="update-icon">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </div>
        <h3>Nova atualização disponível</h3>
        <p className="update-ver">Versão {info.version} <span className="update-ver-old">(você tem {LOCAL_VERSION})</span></p>
        <p className="update-notes">{info.notes || 'Uma nova versão do Fotos Salve está pronta com melhorias.'}</p>
        <div className="update-actions">
          <button className="btn-primary" onClick={onUpdate} disabled={downloading}>
            {downloading ? 'Baixando atualização...' : 'Atualizar agora'}
          </button>
          {!info.required && <button className="btn-soft" onClick={onDismiss} disabled={downloading}>Agora não</button>}
        </div>
        <p className="update-hint">O download será feito pelo app. Ao terminar, toque na notificação para instalar.</p>
      </div>
    </div>
  );
}
