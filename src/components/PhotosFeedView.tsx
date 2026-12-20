import { useMemo, useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props {
  items: MediaItem[];
  loading: boolean;
  onOpen: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
  onUpload: () => void;
  search: string;
  quota?: { limitBytes: number; usedBytes: number; remainingBytes: number; percent: number } | null;
}

function fmtBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024; const s = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(s.length - 1, Math.floor(Math.log(bytes) / Math.log(k)));
  return `${(bytes / Math.pow(k, i)).toFixed(i > 1 ? 1 : 0)} ${s[i]}`;
}

function dayLabel(iso: string) {
  const d = new Date(iso);
  const now = new Date();
  const sameDay = d.toDateString() === now.toDateString();
  if (sameDay) return 'Hoje';
  const y = new Date(now); y.setDate(now.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return 'Ontem';
  const diff = (now.getTime() - d.getTime()) / 86400000;
  if (diff < 7) return 'Esta semana';
  if (diff < 30) return 'Este mês';
  return d.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function MediaTile({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  const isVideo = item.kind === 'video';
  return (
    <article className={`gf-tile ${isVideo ? 'is-video' : ''}`} onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen()}>
      <div className="gf-tile-media">
        {broken ? (
          <div className="gf-tile-fallback"><span>{isVideo ? 'Vídeo' : 'Foto'}</span></div>
        ) : isVideo ? (
          <video src={`${src}#t=0.15`} muted playsInline preload="metadata" onLoadedData={(e) => { try { e.currentTarget.currentTime = 0.15; } catch {} }} onError={() => setBroken(true)} />
        ) : (
          <img src={src} alt={item.fileName || 'Foto'} loading="lazy" decoding="async" onError={() => setBroken(true)} />
        )}
        <div className="gf-tile-scrim" />
        {isVideo && (
          <span className="gf-tile-badge">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>
            Vídeo
          </span>
        )}
        <button className="gf-tile-del" title="Apagar" aria-label="Apagar" onClick={(e) => { e.stopPropagation(); onDelete(); }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
        </button>
      </div>
      <div className="gf-tile-meta">
        <span className="gf-tile-name" title={item.fileName}>{item.fileName || 'Sem nome'}</span>
      </div>
    </article>
  );
}

export function PhotosFeedView({ items, loading, onOpen, onDelete, onUpload, search, quota }: Props) {
  const [filter, setFilter] = useState<'all' | 'photo' | 'video'>('all');
  const q = (search || '').trim().toLowerCase();
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);

  const filtered = useMemo(() => {
    return safe.filter(i => {
      if (filter !== 'all' && i.kind !== filter) return false;
      if (q && !(i.fileName || '').toLowerCase().includes(q)) return false;
      return true;
    });
  }, [safe, filter, q]);

  const groups = useMemo(() => {
    const map = new Map<string, MediaItem[]>();
    for (const it of filtered) {
      const label = dayLabel(it.createdAt || new Date().toISOString());
      if (!map.has(label)) map.set(label, []);
      map.get(label)!.push(it);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const photosCount = safe.filter(i => i.kind === 'photo').length;
  const videosCount = safe.filter(i => i.kind === 'video').length;

  return (
    <div className="page-wrap gf-page">
      <div className="gf-hero-row">
        <div className="gf-hero-copy">
          <p className="page-kicker">Sua biblioteca</p>
          <h1 className="gf-title">Fotos</h1>
          <p className="gf-sub">{safe.length} itens na nuvem{quota ? ` · ${fmtBytes(quota.usedBytes)} de ${fmtBytes(quota.limitBytes)}` : ''}</p>
        </div>
        <button className="btn-primary gf-cta" onClick={onUpload}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14"/></svg>
          Enviar
        </button>
      </div>

      <div className="gf-chips">
        {([
          ['all', `Tudo (${safe.length})`],
          ['photo', `Fotos (${photosCount})`],
          ['video', `Vídeos (${videosCount})`],
        ] as const).map(([id, label]) => (
          <button key={id} className={`gf-chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>{label}</button>
        ))}
      </div>

      {loading ? (
        <div className="gf-grid">
          {Array.from({ length: 12 }).map((_, i) => <div key={i} className="gf-skeleton" />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state gf-empty">
          <div className="empty-icon">
            <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="9.5" r="1.2" fill="currentColor" stroke="none"/><path d="M21 16l-5.2-5.2L5 21"/></svg>
          </div>
          <h3>{q ? 'Nada encontrado' : 'Nenhuma memória ainda'}</h3>
          <p>{q ? `Nenhum resultado para "${search}".` : 'Envie suas fotos e vídeos para vê-los aqui, com visual limpo e organizado.'}</p>
          {!q && <button className="btn-primary" onClick={onUpload}>Enviar agora</button>}
        </div>
      ) : (
        <div className="gf-feed">
          {groups.map(([label, group]) => (
            <section key={label} className="gf-group">
              <div className="gf-group-head">
                <h2>{label}</h2>
                <span>{group.length}</span>
              </div>
              <div className="gf-grid">
                {group.map(item => <MediaTile key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
