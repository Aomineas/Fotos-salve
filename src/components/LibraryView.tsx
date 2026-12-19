import { useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props { items: MediaItem[]; loading: boolean; onOpen: (i: MediaItem) => void; onDelete: (i: MediaItem) => void; onUpload: () => void; search: string; }

function fmtBytes(b: number) { if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB','TB']; const i=Math.floor(Math.log(b)/Math.log(k)); return `${(b/Math.pow(k,i)).toFixed(1)} ${s[i]}`; }

export function LibraryView({ items, loading, onOpen, onDelete, onUpload, search }: Props) {
  const [filter, setFilter] = useState<'all'|'photo'|'video'>('all');
  const q = (search || '').trim().toLowerCase();
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);
  const filtered = safe.filter(i => (filter === 'all' || i.kind === filter) && (!q || (i.fileName || '').toLowerCase().includes(q)));

  return (
    <div className="page-wrap">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <p className="page-kicker">Tudo em um só lugar</p>
            <h1>Biblioteca</h1>
            <p className="page-sub">Organize, encontre e gerencie seus arquivos com rapidez.</p>
          </div>
          <button className="btn-primary" onClick={onUpload}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14"/></svg>
            Enviar
          </button>
        </div>
        <div className="filter-row">
          {([['all','Todos'], ['photo','Fotos'], ['video','Vídeos']] as const).map(([k, label]) => (
            <button key={k} className={`chip ${filter === k ? 'active' : ''}`} onClick={() => setFilter(k)}>{label}</button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="empty-block"><div className="spinner" /><p>Carregando biblioteca...</p></div>
      ) : filtered.length === 0 ? (
        <div className="empty-block">
          <div className="empty-icon">
            <svg width="44" height="44" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 19.5v-15A2.5 2.5 0 0 1 6.5 2H20v20H6.5a2.5 2.5 0 0 1 0-5H20"/></svg>
          </div>
          <h3>Nada por aqui</h3>
          <p>Envie arquivos ou ajuste o filtro para ver seus itens.</p>
          <button className="btn-primary" onClick={onUpload}>Enviar arquivo</button>
        </div>
      ) : (
        <div className="lib-list">
          {filtered.map(item => <Row key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
        </div>
      )}
    </div>
  );
}

function Row({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  return (
    <div className="lib-row" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e)=>e.key==='Enter'&&onOpen()}>
      <div className="lib-thumb">
        {item.kind === 'photo' ? (
          !broken ? <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} /> : <span className="lib-thumb-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="9.5" r="1.2"/><path d="m21 16-5.2-5.2L6 20"/></svg></span>
        ) : (!broken ? <><video src={`${src}#t=0.15`} muted preload="metadata" playsInline onError={() => setBroken(true)} /><span className="lib-play-mini"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg></span></> : <span className="lib-thumb-icon"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m8 6 10 6-10 6z"/><rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/></svg></span>)}
      </div>
      <div className="lib-meta">
        <p className="lib-name" title={item.fileName}>{item.fileName}</p>
        <p className="lib-sub">{item.kind === 'photo' ? 'Foto' : 'Vídeo'} · {fmtBytes(item.size)} · {new Date(item.dateUploaded).toLocaleDateString('pt-BR')}</p>
      </div>
      <div className="lib-actions">
        <a className="icon-btn" href={src} download={item.fileName} title="Baixar" aria-label="Baixar" onClick={(e)=>e.stopPropagation()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 20h16"/></svg>
        </a>
        <button className="icon-btn danger" onClick={(e)=>{ e.stopPropagation(); onDelete(); }} title="Apagar" aria-label="Apagar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
        </button>
      </div>
    </div>
  );
}
