import { useEffect, useState } from 'react';
import { checkForUpdate, dismissVersion, APP_VERSION, type UpdateInfo } from '../update';

interface Props {
  manual?: UpdateInfo | null;
  onManualClose?: () => void;
}

export function UpdateBanner({ manual = null, onManualClose }: Props) {
  const [info, setInfo] = useState<UpdateInfo | null>(null);
  const [show, setShow] = useState(false);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    let dead = false;
    (async () => {
      const r = await checkForUpdate();
      if (dead || !r.update) return;
      setInfo(r.update);
      setShow(true);
    })();
    return () => { dead = true; };
  }, []);

  // manual trigger (from Settings "Verificar atualização")
  useEffect(() => {
    if (manual) {
      setInfo(manual);
      setShow(true);
      setDownloading(false);
    }
  }, [manual]);

  const active = show && (manual || info);
  const current = manual || info;
  if (!active || !current) return null;

  const onUpdate = () => {
    setDownloading(true);
    const url = current.apkUrl + (current.apkUrl.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(current.version);
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.download = `Fotos-Salve-${current.version}.apk`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    // fallback: navegação direta (WebView/Android baixa via DownloadManager)
    setTimeout(() => { window.location.href = url; }, 900);
    setTimeout(() => setDownloading(false), 8000);
  };

  const onDismiss = () => {
    if (!current.required && !manual) dismissVersion(current.version);
    setShow(false);
    if (manual) onManualClose?.();
  };

  return (
    <div className="update-overlay" role="dialog" aria-modal="true">
      <div className="update-modal">
        <div className="update-icon">
          <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><polyline points="7 10 12 15 17 10"/><line x1="12" y1="15" x2="12" y2="3"/></svg>
        </div>
        <h3>Nova atualização disponível</h3>
        <p className="update-ver">Versão {current.version} <span className="update-ver-old">(você tem {APP_VERSION})</span></p>
        <p className="update-notes">{current.notes || 'Uma nova versão do Fotos Salve está pronta com melhorias e correções.'}</p>
        <div className="update-actions">
          <button className="btn-primary" onClick={onUpdate} disabled={downloading}>
            {downloading ? 'Baixando atualização...' : 'Atualizar agora'}
          </button>
          {!current.required && <button className="btn-soft" onClick={onDismiss} disabled={downloading}>Agora não</button>}
        </div>
        <p className="update-hint">O download será feito pelo app. Ao terminar, toque na notificação/arquivo para instalar (permita “Instalar apps desconhecidos” se o Android pedir).</p>
      </div>
    </div>
  );
}
