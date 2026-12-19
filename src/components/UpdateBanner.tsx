import { useEffect, useState } from 'react';
import { checkForUpdate, dismissVersion, APP_VERSION, type UpdateInfo } from '../update';

interface Props {
  manual?: UpdateInfo | null;
  manualInfo?: UpdateInfo | null;
  onManualClose?: () => void;
  onManualHandled?: () => void;
}

export function UpdateBanner({ manual = null, manualInfo = null, onManualClose, onManualHandled }: Props) {
  const manualTrigger = manualInfo ?? manual;
  const closeManual = onManualHandled ?? onManualClose;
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

  useEffect(() => {
    if (manualTrigger) {
      setInfo(manualTrigger);
      setShow(true);
      setDownloading(false);
    }
  }, [manualTrigger]);

  const active = show && (manualTrigger || info);
  const current = manualTrigger || info;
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
    setTimeout(() => { window.location.href = url; }, 900);
    setTimeout(() => setDownloading(false), 8000);
  };

  const onDismiss = () => {
    if (!current.required && !manualTrigger) dismissVersion(current.version);
    setShow(false);
    if (manualTrigger) closeManual?.();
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
            {downloading ? 'Baixando atualização...' : '⬇️ Baixar atualização'}
          </button>
          <a className="btn-soft" href={current.apkUrl + (current.apkUrl.includes('?') ? '&' : '?') + 'v=' + encodeURIComponent(current.version)} target="_blank" rel="noopener" download={`Fotos-Salve-${current.version}.apk`} style={{display:'inline-flex',alignItems:'center',justifyContent:'center',textDecoration:'none'}}>
            Download direto (APK)
          </a>
          {!current.required && <button className="btn-ghost" onClick={onDismiss} disabled={downloading} style={{background:'none',border:'none',color:'#7a8aa8',cursor:'pointer',padding:'6px'}}>Agora não</button>}
        </div>
        <p className="update-hint">Toque em "Baixar atualização". Ao terminar, abra o arquivo baixado para instalar (permita "Instalar apps desconhecidos" se o Android pedir).</p>
      </div>
    </div>
  );
}
