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
            <p className="page-sub">{filtered.length} item(ns) • {fmtBytes(filtered.reduce((a,i)=>a+(Number(i?.size)||0),0))} no total.</p>
          </div>
          <div className="filter-chips">
            <button className={`chip ${filter==='all'?'active':''}`} onClick={()=>setFilter('all')}>Tudo</button>
            <button className={`chip ${filter==='photo'?'active':''}`} onClick={()=>setFilter('photo')}>Fotos</button>
            <button className={`chip ${filter==='video'?'active':''}`} onClick={()=>setFilter('video')}>Vídeos</button>
            <button className="chip" onClick={onUpload}>＋ Enviar</button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="library-list">{Array.from({length:6}).map((_,i)=><div key={i} className="skeleton" style={{height:84, borderRadius:14}}/>)}</div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📚</div>
          <h3>{search ? 'Nenhum item encontrado' : 'Sua biblioteca está vazia'}</h3>
          <p>{search ? 'Tente outro termo de busca.' : 'Quando você fizer uploads, eles aparecerão aqui organizados por data.'}</p>
          {!search && <div className="empty-actions"><button className="btn-primary" onClick={onUpload}>Enviar arquivos</button></div>}
        </div>
      ) : (
        <div className="library-list">
          {filtered.map(item => <Row key={item.id} item={item} onOpen={()=>onOpen(item)} onDelete={()=>onDelete(item)} />)}
        </div>
      )}
    </div>
  );
}

function Row({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  return (
    <div className="media-row" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e)=>(e.key==='Enter'||e.key===' ')&&onOpen()}>
      <div className="media-row-thumb">
        {!broken ? (
          item.kind === 'photo' ? <img src={src} alt={item.fileName} loading="lazy" onError={()=>setBroken(true)} /> : <video src={src} muted preload="metadata" onError={()=>setBroken(true)} />
        ) : <div className="media-thumb-fallback" style={{minHeight:120}}><span className="media-thumb-icon">{item.kind==='photo'?'▣':'▶'}</span></div>}
        {item.kind === 'video' && <span className="video-badge">VÍDEO</span>}
      </div>
      <div className="media-row-info">
        <p className="media-row-title" title={item.fileName}>{item.fileName}</p>
        <p className="media-row-meta">{item.kind === 'photo' ? 'Foto' : 'Vídeo'} • {fmtBytes(item.size)} • {new Date(item.dateUploaded).toLocaleString('pt-BR')}</p>
        <p className="media-row-meta" style={{marginTop:6}}><span className="cloud-badge" title="Salvo na nuvem"><svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M20 6 9 17l-5-5"/></svg>Na nuvem</span></p>
      </div>
      <div className="media-row-actions" onClick={(e)=>e.stopPropagation()}>
        <a className="icon-btn" href={src} download={item.fileName} title="Baixar" aria-label="Baixar" onClick={(e)=>e.stopPropagation()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 20h16"/></svg>
        </a>
        <button className="icon-btn danger" onClick={onDelete} title="Apagar" aria-label="Apagar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
        </button>
      </div>
    </div>
  );
}

