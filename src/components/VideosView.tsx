import { useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props { items: MediaItem[]; loading: boolean; onOpen: (i: MediaItem) => void; onDelete: (i: MediaItem) => void; onUpload: () => void; search: string; }

function fmtBytes(b: number) { if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB']; const i=Math.floor(Math.log(b)/Math.log(k)); return `${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`; }

export function VideosView({ items, loading, onOpen, onDelete, onUpload, search }: Props) {
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);
  const q = (search || '').trim().toLowerCase();
  const videos = safe.filter(i => i.kind === 'video').filter(i => !q || (i.fileName || '').toLowerCase().includes(q));
  return (
    <div className="page-wrap">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <p className="page-kicker">Sua coleção</p>
            <h1>Vídeos</h1>
            <p className="page-sub">{videos.length} vídeo{videos.length !== 1 ? 's' : ''} salvos com segurança na nuvem.</p>
          </div>
          <button className="btn-primary" onClick={onUpload}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
            Enviar vídeo
          </button>
        </div>
      </div>
      {loading ? (
        <div className="empty-block"><div className="spinner" /><p>Carregando vídeos...</p></div>
      ) : videos.length === 0 ? (
        <div className="empty-block">
          <div className="empty-icon">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="m15 10 4.553-2.276A1 1 0 0 1 21 8.618v6.764a1 1 0 0 1-1.447.894L15 14z"/><rect x="3" y="6" width="12" height="12" rx="2.5"/></svg>
          </div>
          <h3>Nenhum vídeo ainda</h3>
          <p>Envie seus vídeos e veja a prévia aqui, sem precisar abrir um por um.</p>
          <button className="btn-primary" onClick={onUpload}>Enviar vídeo</button>
        </div>
      ) : (
        <div className="media-grid">
          {videos.map(item => <VideoCard key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
        </div>
      )}
    </div>
  );
}

function VideoCard({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  return (
    <article className="media-card video-card" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e)=>e.key==='Enter'&&onOpen()}>
      <div className="media-thumb">
        {!broken ? (
          <video src={`${src}#t=0.15`} muted preload="metadata" playsInline onError={() => setBroken(true)} />
        ) : (
          <div className="media-thumb-fallback"><span className="media-thumb-icon"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m8 6 10 6-10 6z"/><rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/></svg></span></div>
        )}
        <span className="video-badge">VÍDEO</span>
        <div className="video-play-overlay" aria-hidden="true">
          <span className="video-play-overlay-btn"><svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg></span>
        </div>
        <div className="media-overlay">
          <button className="icon-btn danger" onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Apagar" aria-label="Apagar">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
          </button>
        </div>
      </div>
      <div className="media-meta">
        <div className="media-avatar">V</div>
        <div className="media-text">
          <p className="media-title" title={item.fileName}>{item.fileName}</p>
          <p className="media-sub"><span className="cloud-badge" title="Salvo na nuvem"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5"/></svg>Na nuvem</span> <span className="media-dot">•</span> {fmtBytes(item.size)}</p>
          <p className="media-sub">{new Date(item.dateUploaded).toLocaleDateString('pt-BR')}</p>
        </div>
      </div>
    </article>
  );
}
