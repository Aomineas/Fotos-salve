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
            <p className="page-sub">{videos.length} vídeo{videos.length !== 1 ? 's' : ''} salvos com Salvo na nuvem.</p>
          </div>
          <div className="filter-chips">
            <button className="chip active" onClick={onUpload}>＋ Enviar vídeos</button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="media-grid">{Array.from({length:8}).map((_,i)=><div key={i} className="media-card"><div className="media-thumb skeleton"/><div className="media-meta"><div className="skeleton skeleton-circle"/><div className="media-text"><div className="skeleton skeleton-line"/><div className="skeleton skeleton-line short"/></div></div></div>)}</div>
      ) : videos.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🎬</div>
          <h3>{search ? 'Nenhum vídeo encontrado' : 'Nenhum vídeo ainda'}</h3>
          <p>{search ? 'Tente outro termo de busca.' : 'Envie seus vídeos e mantenha tudo salvo com segurança.'}</p>
          {!search && <div className="empty-actions"><button className="btn-primary" onClick={onUpload}>Enviar vídeos</button></div>}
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
    <article className="media-card video-card" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e)=>(e.key==='Enter'||e.key===' ')&&onOpen()}>
      <div className="media-thumb">
        {!broken ? <video src={src} muted preload="metadata" onError={()=>setBroken(true)} /> : <div className="media-thumb-fallback"><span className="media-thumb-icon">▶</span></div>}
        <span className="video-badge">VÍDEO</span>
        <div className="media-card-overlay">
          <button className="card-action" onClick={(e)=>{e.stopPropagation(); onDelete();}} aria-label="Apagar" title="Apagar">🗑</button>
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

