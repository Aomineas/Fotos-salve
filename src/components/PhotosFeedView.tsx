import { useEffect, useMemo, useRef, useState } from 'react';
import type { MediaItem } from '../types';
import { api } from '../api';

interface Props {
  items: MediaItem[];
  loading: boolean;
  onOpen: (item: MediaItem) => void;
  onDelete: (item: MediaItem) => void;
  onDeleteMany?: (ids: string[]) => Promise<void> | void;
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

function MediaTile({ item, onOpen, onDelete, selectionMode, selected, onToggleSelect, onLongPress }: {
  item: MediaItem; onOpen: () => void; onDelete: () => void;
  selectionMode: boolean; selected: boolean; onToggleSelect: () => void; onLongPress: () => void;
}) {
  const [broken, setBroken] = useState(false);
  const src = api.mediaFileUrl(item.id);
  const isVideo = item.kind === 'video';
  const pressTimer = useRef<any>(null);
  const longFired = useRef(false);
  const startPress = () => { if (selectionMode) return; longFired.current = false; pressTimer.current = setTimeout(() => { pressTimer.current = null; longFired.current = true; onLongPress(); }, 420); };
  const cancelPress = () => { if (pressTimer.current) { clearTimeout(pressTimer.current); pressTimer.current = null; } };
  const handleClick = () => { if (longFired.current) { longFired.current = false; return; } if (selectionMode) onToggleSelect(); else onOpen(); };
  return (
    <article className={`gf-tile ${isVideo ? 'is-video' : ''} ${selectionMode ? 'selecting' : ''} ${selected ? 'selected' : ''}`}
      onClick={handleClick} role="button" tabIndex={0}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && handleClick()}
      onPointerDown={startPress} onPointerUp={cancelPress} onPointerLeave={cancelPress} onPointerCancel={cancelPress}
      onContextMenu={(e) => { if (!selectionMode) { e.preventDefault(); onLongPress(); } }}>
      <div className="gf-tile-media">
        {broken ? (
          <div className="gf-tile-fallback"><span>{isVideo ? 'Vídeo' : 'Foto'}</span></div>
        ) : isVideo ? (
          <video src={`${src}#t=0.15`} muted playsInline preload="metadata" onLoadedData={(e) => { try { e.currentTarget.currentTime = 0.15; } catch {} }} onError={() => setBroken(true)} />
        ) : (
          <img src={src} alt={(item as any).fileName || item.name || 'Foto'} loading="lazy" decoding="async" onError={() => setBroken(true)} />
        )}
        <div className="gf-tile-scrim" />
        {isVideo && !selectionMode && (
          <span className="gf-tile-badge"><svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg>Vídeo</span>
        )}
        {selectionMode ? (
          <button className={`gf-tile-check ${selected ? 'checked' : ''}`} aria-label={selected ? 'Desmarcar' : 'Selecionar'}
            onClick={(e) => { e.stopPropagation(); onToggleSelect(); }}>
            {selected && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M5 12.5 10 17l9-10"/></svg>}
          </button>
        ) : (
          <button className="gf-tile-del" title="Apagar" aria-label="Apagar" onClick={(e) => { e.stopPropagation(); onDelete(); }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
          </button>
        )}
        {selected && <div className="gf-tile-selected-overlay" />}
      </div>
      <div className="gf-tile-meta">
        <span className="gf-tile-name" title={(item as any).fileName || item.name}>{(item as any).fileName || item.name || 'Sem nome'}</span>
      </div>
    </article>
  );
}

export function PhotosFeedView({ items, loading, onOpen, onDelete, onDeleteMany, onUpload, search, quota }: Props) {
  const [filter, setFilter] = useState<'all' | 'photo' | 'video'>('all');
  const [selectionMode, setSelectionMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [albumBusy, setAlbumBusy] = useState(false);
  const q = (search || '').trim().toLowerCase();
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);

  const filtered = useMemo(() => {
    return safe.filter(i => {
      if (filter !== 'all' && i.kind !== filter) return false;
      if (q && !(((i as any).fileName || i.name || '') as string).toLowerCase().includes(q)) return false;
      return true;
    });
  }, [safe, filter, q]);

  useEffect(() => {
    setSelected(prev => {
      const next = new Set(Array.from(prev).filter(id => safe.some(i => i.id === id)));
      if (next.size === 0 && selectionMode) setSelectionMode(false);
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [items]);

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
  const toggleSelect = (id: string) => {
    setSelected(prev => {
      const n = new Set(prev);
      if (n.has(id)) n.delete(id);
      else if (n.size < 50) n.add(id);
      return n;
    });
  };
  const enterSelection = (id: string) => { setSelectionMode(true); setSelected(new Set([id])); };
  const clearSelection = () => { setSelectionMode(false); setSelected(new Set()); };
  const selectAll = () => setSelected(new Set(filtered.slice(0, 50).map(i => i.id)));
  const deleteSelected = async () => {
    const ids = Array.from(selected);
    if (!ids.length || busy) return;
    if (!window.confirm(`Apagar ${ids.length} item(ns)? Essa ação não pode ser desfeita.`)) return;
    setBusy(true);
    try { await onDeleteMany?.(ids); clearSelection(); } finally { setBusy(false); }
  };

  const addToAlbum = async () => {
    const ids = Array.from(selected);
    if (!ids.length || albumBusy) return;
    setAlbumBusy(true);
    try {
      const r = await api.listAlbums();
      const albums = (r.items || []) as { id: string; name: string; count: number }[];
      let targetId = '';
      if (albums.length === 0) {
        const name = window.prompt('Você ainda não tem álbuns. Digite o nome do novo álbum:');
        if (!name || !name.trim()) return;
        const created = await api.createAlbum(name.trim(), ids);
        window.alert(`Álbum criado e ${ids.length} item(ns) adicionados.`);
        clearSelection();
        return;
      }
      const menu = albums.map((a, i) => `${i + 1}. ${a.name} (${a.count})`).join('\n');
      const pick = window.prompt(`Adicionar ${ids.length} item(ns) em qual álbum?\nDigite o número:\n\n${menu}\n\nOu digite um nome novo para criar:`);
      if (!pick) return;
      const idx = parseInt(pick, 10);
      if (!Number.isNaN(idx) && idx >= 1 && idx <= albums.length) {
        targetId = albums[idx - 1].id;
        const res = await api.addToAlbum(targetId, ids);
        window.alert(`${res.added || ids.length} item(ns) adicionados ao álbum "${albums[idx - 1].name}".`);
      } else {
        const created = await api.createAlbum(pick.trim(), ids);
        window.alert(`Álbum "${pick.trim()}" criado com ${ids.length} item(ns).`);
      }
      clearSelection();
    } catch (e: any) {
      window.alert(e?.message || 'Falha ao adicionar ao álbum.');
    } finally { setAlbumBusy(false); }
  };

  return (
    <div className="page-wrap gf-page">
      <div className="gf-hero-row">
        <div className="gf-hero-copy">
          <p className="page-kicker">Sua biblioteca</p>
          <h1 className="gf-title brand-name-glow brand-name-glow-hero">Fotos <span className="brand-name-rest">Salve</span></h1>
          <p className="gf-sub">{safe.length} itens na nuvem{quota ? ` · ${fmtBytes(quota.usedBytes)} de ${fmtBytes(quota.limitBytes)}` : ''}</p>
        </div>
        {!selectionMode && (
          <button className="btn-primary gf-cta" onClick={onUpload}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14"/></svg>
            Enviar
          </button>
        )}
      </div>

      {selectionMode ? (
        <div className="gf-select-bar">
          <div className="gf-select-left">
            <button className="gf-chip" onClick={clearSelection}>Cancelar</button>
            <span className="gf-select-count">{selected.size} selecionada(s)</span>
            {selected.size >= 50 && <span className="gf-select-limit">Limite: 50</span>}
          </div>
          <div className="gf-select-actions">
            <button className="gf-chip" onClick={selectAll}>Selecionar tudo (até 50)</button>
            <button className="gf-chip" disabled={selected.size === 0 || albumBusy} onClick={() => void addToAlbum()}>
              {albumBusy ? 'Adicionando...' : 'Adicionar ao álbum'}
            </button>
            <button className="btn-danger-soft" disabled={selected.size === 0 || busy} onClick={() => void deleteSelected()}>
              {busy ? 'Apagando...' : `Apagar (${selected.size})`}
            </button>
          </div>
        </div>
      ) : (
        <div className="gf-chips">
          {([
            ['all', `Tudo (${safe.length})`],
            ['photo', `Fotos (${photosCount})`],
            ['video', `Vídeos (${videosCount})`],
          ] as const).map(([id, label]) => (
            <button key={id} className={`gf-chip ${filter === id ? 'active' : ''}`} onClick={() => setFilter(id)}>{label}</button>
          ))}
          {safe.length > 0 && <button className="gf-chip gf-chip-select" onClick={() => setSelectionMode(true)}>Selecionar</button>}
        </div>
      )}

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
                {group.map(item => (
                  <MediaTile key={item.id} item={item}
                    onOpen={() => onOpen(item)} onDelete={() => onDelete(item)}
                    selectionMode={selectionMode} selected={selected.has(item.id)}
                    onToggleSelect={() => toggleSelect(item.id)} onLongPress={() => enterSelection(item.id)} />
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      {selectionMode && <p className="gf-select-hint">Toque para selecionar. Segure uma foto para iniciar a seleção. Máximo de 50 por vez.</p>}
    </div>
  );
}
