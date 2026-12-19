import { useEffect, useMemo } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props {
  item: MediaItem;
  items?: MediaItem[];
  onClose: () => void;
  onDelete: (item: MediaItem) => void;
  onPrev: () => void;
  onNext: () => void;
  hasPrev?: boolean;
  hasNext?: boolean;
}

function fmtBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024; const s = ['B','KB','MB','GB','TB']; const i = Math.floor(Math.log(bytes)/Math.log(k));
  return `${(bytes/Math.pow(k,i)).toFixed(1)} ${s[i]}`;
}

export function MediaViewer({ item, items, onClose, onDelete, onPrev, onNext, hasPrev, hasNext }: Props) {
  const src = api.mediaFileUrl(item.id);
  const idx = useMemo(() => (items || []).findIndex(i => i.id === item.id), [items, item.id]);
  const canPrev = typeof hasPrev === 'boolean' ? hasPrev : idx > 0;
  const canNext = typeof hasNext === 'boolean' ? hasNext : (idx >= 0 && idx < (items?.length || 0) - 1);
  const name = item.fileName || (item as any).name || 'Mídia';
  const date = item.dateUploaded || (item as any).createdAt;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowLeft' && canPrev) onPrev();
      if (e.key === 'ArrowRight' && canNext) onNext();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, onPrev, onNext, canPrev, canNext]);

  return (
    <div className="viewer-backdrop" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="viewer" role="dialog" aria-modal="true" aria-label={name}>
        <div className="viewer-topbar">
          <div className="viewer-title-wrap">
            <span className="viewer-kind-badge">{item.kind === 'photo' ? 'FOTO' : 'VÍDEO'}</span>
            <div style={{ minWidth: 0 }}>
              <p className="viewer-title" title={name}>{name}</p>
              <p className="viewer-sub">{fmtBytes(item.size)}{date ? ` • ${new Date(date).toLocaleString('pt-BR')}` : ''}</p>
            </div>
          </div>
          <div className="viewer-actions">
            <a className="icon-btn" href={src} download={name} title="Baixar" aria-label="Baixar">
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
          <button className="viewer-nav prev" onClick={onPrev} disabled={!canPrev} aria-label="Anterior">‹</button>
          <div className="viewer-media">
            {item.kind === 'photo' ? (
              <img src={src} alt={name} className="viewer-img" />
            ) : (
              <video src={src} controls autoPlay className="viewer-video" />
            )}
          </div>
          <button className="viewer-nav next" onClick={onNext} disabled={!canNext} aria-label="Próximo">›</button>
        </div>
      </div>
    </div>
  );
}
