import { useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props {
  items: MediaItem[];
  loading: boolean;
  onOpen: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
  onNavigatePhotos: () => void;
  onNavigateVideos: () => void;
  onUpload?: () => void;
  onOpenUpload?: () => void;
  onNavigateDevice?: () => void;
  search?: string;
  quota?: { limitBytes: number; usedBytes: number; remainingBytes: number; percent: number } | null;
}

function fmtBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024; const s = ['B','KB','MB','GB','TB']; const i = Math.floor(Math.log(bytes)/Math.log(k));
  return `${(bytes/Math.pow(k,i)).toFixed(1)} ${s[i]}`;
}

function Card({ item, onOpen, onDelete }: { item: MediaItem; onOpen: () => void; onDelete: () => void }) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  return (
    <article className={`media-card ${item.kind === 'video' ? 'video-card' : 'photo-card'}`} onClick={onOpen} role="button" tabIndex={0} onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onOpen()}>
      <div className="media-thumb">
                {!broken ? (
          item.kind === 'photo' ? (
            <img src={src} alt={item.fileName} loading="lazy" decoding="async" onError={() => setBroken(true)} />
          ) : (
            <video src={`${src}#t=0.15`} muted preload="metadata" playsInline onError={() => setBroken(true)} />
          )
        ) : (
          <div className="media-thumb-fallback">
            <span className="media-thumb-icon">{item.kind === 'photo' ? (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><rect x="3" y="5" width="18" height="14" rx="3"/><circle cx="8.5" cy="9.5" r="1.2"/><path d="m21 16-5.2-5.2L6 20"/></svg>
            ) : (
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6"><path d="m8 6 10 6-10 6z"/><rect x="2.5" y="4.5" width="19" height="15" rx="3.5"/></svg>
            )}</span>
          </div>
        )}
        {item.kind === 'video' && (
          <>
            <span className="video-badge">VÍDEO</span>
            <div className="video-play-overlay" aria-hidden="true">
              <span className="video-play-overlay-btn">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5.5v13l11-6.5L8 5.5z"/></svg>
              </span>
            </div>
          </>
        )}
        <div className="media-card-overlay">
          <button className="card-action" onClick={(e) => { e.stopPropagation(); onDelete(); }} aria-label="Apagar" title="Apagar">🗑</button>
        </div>
        {item.kind === 'photo' && (
          <div className="photo-meta">
            <span className="photo-title">{item.fileName}</span>
            <span className="photo-size">{fmtBytes(item.size)}</span>
          </div>
        )}
      </div>
      {item.kind === 'video' && (
        <div className="media-meta">
          <div className="media-avatar">V</div>
          <div className="media-text">
            <p className="media-title" title={item.fileName}>{item.fileName}</p>
            <p className="media-sub">Salvo na nuvem <span className="media-dot">•</span> {fmtBytes(item.size)}</p>
            <p className="media-sub">{new Date(item.dateUploaded).toLocaleDateString('pt-BR')}</p>
          </div>
        </div>
      )}
    </article>
  );
}

function Skeleton() {
  return (
    <div className="media-card skeleton-card">
      <div className="media-thumb skeleton" />
      <div className="media-meta">
        <div className="skeleton skeleton-circle" />
        <div className="media-text">
          <div className="skeleton skeleton-line" />
          <div className="skeleton skeleton-line short" />
        </div>
      </div>
    </div>
  );
}

export function HomeView({ items, loading, onOpen, onDelete, onNavigatePhotos, onNavigateVideos, onUpload, onOpenUpload, search = '' }: Props) {
  const triggerUpload = onOpenUpload || onUpload || (() => {});
  const q = (search || '').trim().toLowerCase();
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);
  const filtered = q ? safe.filter(i => ((i.fileName || '') as string).toLowerCase().includes(q)) : safe;
  const photos = filtered.filter(i => i.kind === 'photo').slice(0, 10);
  const videos = filtered.filter(i => i.kind === 'video').slice(0, 8);
  const recent = filtered.slice(0, 12);

  return (
    <div className="page-wrap">
      <div className="page-header">
        <div className="page-header-row">
          <div>
            <p className="page-kicker">{search ? 'Resultados da busca' : 'Sua central de memórias'}</p>
            <h1>{search ? `Buscando por “${search}”` : 'Início'}</h1>
            <p className="page-sub">
              {search
                ? `${filtered.length} item(ns) encontrado(s).`
                : 'Acompanhe seus uploads recentes, fotos e vídeos em um só lugar.'}
            </p>
          </div>
          <div className="filter-chips">
            <button className="chip active" onClick={triggerUpload}>＋ Enviar</button>
            <button className="chip" onClick={onNavigatePhotos}>Fotos</button>
            <button className="chip" onClick={onNavigateVideos}>Vídeos</button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="media-grid">
          {Array.from({ length: 8 }).map((_, i) => <Skeleton key={i} />)}
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <div className="empty-icon">📷</div>
          <h3>{search ? 'Nada encontrado' : 'Sua galeria começa aqui'}</h3>
          <p>{search ? 'Tente buscar por outro nome de arquivo.' : 'Envie suas primeiras fotos e vídeos e eles aparecerão aqui, sincronizados na sua conta.'}</p>
          {!search && (
            <div className="empty-actions">
              <button className="btn-primary" onClick={triggerUpload}>Fazer primeiro upload</button>
            </div>
          )}
        </div>
      ) : (
        <>
          <section className="section-block">
            <div className="section-head">
              <div>
                <p className="page-kicker">Feed</p>
                <h2>Recentes</h2>
              </div>
            </div>
            <div className="media-grid">
              {recent.map(item => <Card key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
            </div>
          </section>

          {!search && photos.length > 0 && (
            <section className="section-block">
              <div className="section-head">
                <div>
                  <p className="page-kicker">Destaques</p>
                  <h2>Fotos</h2>
                </div>
                <button className="section-link" onClick={onNavigatePhotos}>Ver todas →</button>
              </div>
              <div className="media-grid photos-grid">
                {photos.map(item => <Card key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
              </div>
            </section>
          )}

          {!search && videos.length > 0 && (
            <section className="section-block">
              <div className="section-head">
                <div>
                  <p className="page-kicker">Coleção</p>
                  <h2>Vídeos</h2>
                </div>
                <button className="section-link" onClick={onNavigateVideos}>Ver todos →</button>
              </div>
              <div className="media-grid">
                {videos.map(item => <Card key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}

