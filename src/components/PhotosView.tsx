import { useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props { items: MediaItem[]; loading: boolean; onOpen: (i: MediaItem) => void; onDelete: (i: MediaItem) => void; onUpload: () => void; search: string; }

function fmtBytes(b: number) { if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB']; const i=Math.floor(Math.log(b)/Math.log(k)); return `${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`; }

export function PhotosView({ items, loading, onOpen, onDelete, onUpload, search }: Props) {
  const photos = items.filter(i => i.kind === 'photo').filter(i => !search.trim() || i.fileName.toLowerCase().includes(search.toLowerCase()));
  return (
    <div className="page-wrap">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <p className="page-kicker">Sua galeria</p>
            <h1>Fotos</h1>
            <p className="page-sub">{photos.length} foto{photos.length !== 1 ? 's' : ''} salvas na sua nuvem.</p>
          </div>
          <div className="filter-chips">
            <button className="chip active" onClick={onUpload}>＋ Enviar fotos</button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="media-grid photos-grid">{Array.from({length:10}).map((_,i)=><div key={i} className="media-card"><div className="media-thumb skeleton" style={{aspectRatio:'1/1'}}/></div>)}</div>
      ) : photos.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">🖼️</div>
          <h3>{search ? 'Nenhuma foto encontrada' : 'Nenhuma foto ainda'}</h3>
          <p>{search ? 'Tente outro termo de busca.' : 'Envie suas fotos para manter um backup seguro na sua conta.'}</p>
          {!search && <div className="empty-actions"><button className="btn-primary" onClick={onUpload}>Enviar fotos</button></div>}
        </div>
      ) : (
        <div className="media-grid photos-grid">
          {photos.map(item => <PhotoCard key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
        </div>
      )}
    </div>
  );
}

function PhotoCard({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  return (
    <article className="media-card photo-card" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e)=>(e.key==='Enter'||e.key===' ')&&onOpen()}>
      <div className="media-thumb">
        {!broken ? <img src={src} alt={item.fileName} loading="lazy" decoding="async" onError={()=>setBroken(true)} /> : <div className="media-thumb-fallback photo-fallback"><span className="media-thumb-icon">▣</span></div>}
        <div className="media-card-overlay">
          <button className="card-action" onClick={(e)=>{e.stopPropagation(); onDelete();}} aria-label="Apagar" title="Apagar">🗑</button>
        </div>
        <div className="photo-meta">
          <span className="photo-title" title={item.fileName}>{item.fileName}</span>
          <span className="photo-size">{fmtBytes(item.size)}</span>
          <span className="cloud-badge" title="Salvo na nuvem"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5"/></svg>Na nuvem</span>
        </div>
      </div>
    </article>
  );
}
