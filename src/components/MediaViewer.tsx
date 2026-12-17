import { useEffect } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props {
  item: MediaItem;
  onClose: () => void;
  onDelete: (item: MediaItem) => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
}

function fmtBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024; const s = ['B','KB','MB','GB','TB']; const i = Math.floor(Math.log(bytes)/Math.log(k));
  return `${(bytes/Math.pow(k,i)).toFixed(1)} ${s[i]}`;
}

export function MediaViewer({ item, onClose, onDelete, onPrev, onNext, hasPrev, hasNext }: Props) {
  const src = api.mediaFileUrl(item.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && hasPrev) onPrev();
      if (e.key === 'ArrowRight' && hasNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext, hasPrev, hasNext]);

  return (
    <div className="viewer-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="viewer" role="dialog" aria-modal="true" aria-label={item.fileName}>
        <div className="viewer-topbar">
          <div className="viewer-title-wrap">
            <span className="viewer-kind-badge">{item.kind === 'photo' ? 'FOTO' : 'VÍDEO'}</span>
            <div style={{minWidth:0}}>
              <p className="viewer-title" title={item.fileName}>{item.fileName}</p>
              <p className="viewer-sub">{fmtBytes(item.size)}{item.dateUploaded ? ` • ${new Date(item.dateUploaded).toLocaleString('pt-BR')}` : ''}</p>
            </div>
          </div>
          <div className="viewer-actions">
            <a className="icon-btn" href={src} download={item.fileName} title="Baixar" aria-label="Baixar">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 20h16"/></svg>
            </a>
            <button className="icon-btn danger" onClick={() => onDelete(item)} title="Apagar" aria-label="Apagar">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
            </button>
            <button className="icon-btn" onClick={onClose} title="Fechar (Esc)" aria-label="Fechar">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          </div>
        </div>

        <div className="viewer-stage">
          <button className="viewer-nav prev" onClick={onPrev} disabled={!hasPrev} aria-label="Anterior">‹</button>
          <div className="viewer-media">
            {item.kind === 'photo' ? (
              <img src={src} alt={item.fileName} className="viewer-img" />
            ) : (
              <video src={src} controls autoPlay className="viewer-video" />
            )}
          </div>
          <button className="viewer-nav next" onClick={onNext} disabled={!hasNext} aria-label="Próximo">›</button>
        </div>
      </div>
    </div>
  );
}
