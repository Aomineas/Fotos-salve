import { useMemo, useState } from 'react';
import type { MediaItem, MediaKind } from '../types';
import { api } from '../api';
import { DeviceView } from './DeviceView';

interface Quota { limitBytes: number; usedBytes: number; remainingBytes: number; percent: number; }
interface Props {
  items: MediaItem[];
  loading: boolean;
  onOpen: (i: MediaItem) => void;
  onDelete: (i: MediaItem) => void;
  onUpload: (kind: MediaKind) => void;
  search: string;
  // device props
  cloudItems: MediaItem[];
  onUploadFiles: (files: File[], kind: MediaKind) => Promise<void>;
  onRefreshCloud: () => Promise<void>;
  quota?: Quota | null;
}

function fmtBytes(b: number) { if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB','TB']; const i=Math.min(s.length-1, Math.floor(Math.log(b)/Math.log(k))); return `${(b/Math.pow(k,i)).toFixed(i>1?1:0)} ${s[i]}`; }

export function CollectionsView({ items, loading, onOpen, onDelete, onUpload, search, cloudItems, onUploadFiles, onRefreshCloud, quota }: Props) {
  const [tab, setTab] = useState<'cloud' | 'device'>('cloud');
  const [filter, setFilter] = useState<'all'|'photo'|'video'>('all');
  const q = (search || '').trim().toLowerCase();
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);

  const filtered = useMemo(() => safe.filter(i => {
    if (filter !== 'all' && i.kind !== filter) return false;
    if (q && !(i.fileName || '').toLowerCase().includes(q)) return false;
    return true;
  }), [safe, filter, q]);

  const photos = safe.filter(i => i.kind === 'photo').length;
  const videos = safe.filter(i => i.kind === 'video').length;

  return (
    <div className="page-wrap gf-page">
      <div className="gf-hero-row">
        <div className="gf-hero-copy">
          <p className="page-kicker">Organize</p>
          <h1 className="gf-title">Coleções</h1>
          <p className="gf-sub">Sua nuvem e os arquivos do seu aparelho em um só lugar.</p>
        </div>
        <button className="btn-primary gf-cta" onClick={() => onUpload('photo')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14"/></svg>
          Enviar
        </button>
      </div>

      <div className="gf-seg">
        <button className={`gf-seg-btn ${tab === 'cloud' ? 'active' : ''}`} onClick={() => setTab('cloud')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M7 18a4 4 0 0 1-.5-7.97A5.5 5.5 0 0 1 17.1 8.6 4 4 0 0 1 17 18H7Z"/></svg>
          Na nuvem
        </button>
        <button className={`gf-seg-btn ${tab === 'device' ? 'active' : ''}`} onClick={() => setTab('device')}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="7" y="3" width="10" height="18" rx="2.2"/><path d="M10 17h4"/></svg>
          No dispositivo
        </button>
      </div>

      {tab === 'device' ? (
        <div className="gf-device-wrap">
          <DeviceView cloudItems={cloudItems} onUploadFiles={onUploadFiles} onOpenCloud={onOpen} onRefreshCloud={onRefreshCloud} search={search} quota={quota || undefined} />
        </div>
      ) : (
        <>
          <div className="gf-chips">
            {([
              ['all', `Tudo (${safe.length})`],
              ['photo', `Fotos (${photos})`],
              ['video', `Vídeos (${videos})`],
            ] as const).map(([id, label]) => (
              <button key={id} className={`gf-chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>{label}</button>
            ))}
          </div>

          {loading ? (
            <div className="lib-list">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="lib-row skeleton" style={{ height: 74 }} />)}</div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <div className="empty-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 7h16M7 7V5h10v2M7 7l1 12h8l1-12"/></svg></div>
              <h3>{q ? 'Nada encontrado' : 'Nenhum arquivo aqui'}</h3>
              <p>{q ? `Nenhum resultado para "${search}".` : 'Envie fotos e vídeos para montar sua coleção.'}</p>
              {!q && <button className="btn-primary" onClick={() => onUpload('photo')}>Enviar agora</button>}
            </div>
          ) : (
            <div className="lib-list">
              {filtered.map((item) => <CloudRow key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CloudRow({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  const isVideo = item.kind === 'video';
  return (
    <div className="lib-row gf-lib-row" onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen()}>
      <div className="lib-thumb">
        {broken ? <div className="media-fallback small"><span>{isVideo ? 'Vídeo' : 'Foto'}</span></div>
          : isVideo ? <video src={src} muted playsInline preload="metadata" onError={() => setBroken(true)} />
          : <img src={src} alt="" loading="lazy" onError={() => setBroken(true)} />}
        {isVideo && <span className="lib-play"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></span>}
      </div>
      <div className="lib-meta">
        <p className="lib-name" title={item.fileName}>{item.fileName || 'Sem nome'}</p>
        <p className="lib-sub"><span className={`kind-pill ${item.kind}`}>{isVideo ? 'Vídeo' : 'Foto'}</span><span>{fmtBytes(item.sizeBytes || 0)}</span><span>{new Date(item.createdAt).toLocaleDateString('pt-BR')}</span></p>
      </div>
      <div className="lib-actions">
        <a className="icon-btn" href={api.mediaDownloadUrl(item.id)} download={item.fileName} title="Baixar" aria-label="Baixar" onClick={(e) => e.stopPropagation()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 20h16"/></svg>
        </a>
        <button className="icon-btn danger" onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Apagar" aria-label="Apagar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
        </button>
      </div>
    </div>
  );
}
