import { useEffect, useMemo, useState } from 'react';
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
  cloudItems: MediaItem[];
  onUploadFiles: (files: File[], kind: MediaKind) => Promise<void>;
  onRefreshCloud: () => Promise<void>;
  quota?: Quota | null;
}
type Album = { id: string; name: string; createdAt: string; count: number; coverId?: string|null; coverKind?: string|null };

function fmtBytes(b: number) { if (!b) return '0 B'; const k=1024,s=['B','KB','MB','GB','TB']; const i=Math.min(s.length-1, Math.floor(Math.log(b)/Math.log(k))); return `${(b/Math.pow(k,i)).toFixed(i>1?1:0)} ${s[i]}`; }

export function CollectionsView({ items, loading, onOpen, onDelete, onUpload, search, cloudItems, onUploadFiles, onRefreshCloud, quota }: Props) {
  const [tab, setTab] = useState<'cloud' | 'device'>('cloud');
  const [filter, setFilter] = useState<'all'|'photo'|'video'>('all');
  const [albums, setAlbums] = useState<Album[]>([]);
  const [albumsLoading, setAlbumsLoading] = useState(false);
  const [openAlbum, setOpenAlbum] = useState<Album | null>(null);
  const [albumItems, setAlbumItems] = useState<MediaItem[]>([]);
  const [albumLoading, setAlbumLoading] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const q = (search || '').trim().toLowerCase();
  const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);
  const filtered = useMemo(() => safe.filter(i => {
    if (filter !== 'all' && i.kind !== filter) return false;
    if (q && !(i.fileName || '').toLowerCase().includes(q)) return false;
    return true;
  }), [safe, filter, q]);
  const photos = safe.filter(i => i.kind === 'photo').length;
  const videos = safe.filter(i => i.kind === 'video').length;

  async function loadAlbums() {
    setAlbumsLoading(true);
    try { const r = await api.listAlbums(); setAlbums((r.items || []) as Album[]); }
    catch { /* ignore */ }
    finally { setAlbumsLoading(false); }
  }
  useEffect(() => { loadAlbums(); }, [safe.length]);

  async function openAlbumDetail(a: Album) {
    setOpenAlbum(a); setAlbumLoading(true);
    try { const r = await api.getAlbum(a.id); setAlbumItems(r.items || []); setOpenAlbum({ ...(r.album as Album), count: (r.items||[]).length }); }
    catch { setAlbumItems([]); }
    finally { setAlbumLoading(false); }
  }
  async function createAlbum() {
    const n = name.trim(); if (!n) return;
    setCreating(true);
    try { await api.createAlbum(n); setName(''); await loadAlbums(); }
    finally { setCreating(false); }
  }
  async function renameAlbum(a: Album) {
    const n = window.prompt('Novo nome do álbum:', a.name); if (!n || !n.trim() || n.trim() === a.name) return;
    await api.renameAlbum(a.id, n.trim()); await loadAlbums();
    if (openAlbum?.id === a.id) setOpenAlbum({ ...openAlbum, name: n.trim() });
  }
  async function deleteAlbum(a: Album) {
    if (!window.confirm(`Apagar o álbum "${a.name}"? As mídias não serão apagadas.`)) return;
    await api.deleteAlbum(a.id); if (openAlbum?.id === a.id) { setOpenAlbum(null); setAlbumItems([]); } await loadAlbums();
  }
  async function removeFromAlbum(itemId: string) {
    if (!openAlbum) return;
    await api.removeFromAlbum(openAlbum.id, [itemId]);
    setAlbumItems(prev => prev.filter(i => i.id !== itemId));
    setAlbums(prev => prev.map(a => a.id === openAlbum.id ? { ...a, count: Math.max(0, a.count - 1) } : a));
    setOpenAlbum(a => a ? { ...a, count: Math.max(0, a.count - 1) } : a);
  }

  return (
    <div className="page-wrap gf-page">
      <div className="gf-hero-row">
        <div className="gf-hero-copy">
          <p className="page-kicker">Organize</p>
          <h1 className="gf-title">Coleções</h1>
          <p className="gf-sub">Álbuns, nuvem e arquivos do seu aparelho em um só lugar.</p>
        </div>
        <button className="btn-primary gf-cta" onClick={() => onUpload('photo')}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 5v14M5 12h14"/></svg>
          Enviar
        </button>
      </div>

      <div className="gf-seg">
        <button className={gf-seg-btn } onClick={() => setTab('cloud')}>Na nuvem</button>
        <button className={gf-seg-btn } onClick={() => setTab('device')}>No dispositivo</button>
      </div>

      {tab === 'device' ? (
        <div className="gf-device-wrap">
          <DeviceView cloudItems={cloudItems} onUploadFiles={onUploadFiles} onOpenCloud={onOpen} onRefreshCloud={onRefreshCloud} search={search} quota={quota || undefined} />
        </div>
      ) : (
        <>
          {/* Albums */}
          <div className="gf-card" style={{ marginBottom: 14 }}>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom: 10 }}>
              <div>
                <p className="page-kicker" style={{ marginBottom: 4 }}>Álbuns</p>
                <h3 style={{ margin:0, fontSize: 20, fontWeight: 800 }}>Seus álbuns</h3>
              </div>
              <div style={{ display:'flex', gap:8, alignItems:'center', flexWrap:'wrap' }}>
                <input value={name} onChange={(e)=>setName(e.target.value)} placeholder="Nome do álbum" maxLength={60}
                  style={{ padding:'10px 12px', borderRadius:12, border:'1px solid var(--line)', background:'var(--surface)', color:'var(--text)', minWidth: 180 }} />
                <button className="btn-primary" onClick={createAlbum} disabled={creating || !name.trim()}>{creating ? 'Criando...' : 'Criar álbum'}</button>
              </div>
            </div>
            {albumsLoading ? <p className="muted">Carregando álbuns...</p> : albums.length === 0 ? (
              <p className="muted">Nenhum álbum ainda. Crie um álbum e adicione fotos pela tela Fotos (selecionar → adicionar ao álbum).</p>
            ) : (
              <div style={{ display:'grid', gridTemplateColumns:'repeat(auto-fill,minmax(160px,1fr))', gap:12 }}>
                {albums.map(a => <AlbumCard key={a.id} album={a} onOpen={()=>openAlbumDetail(a)} onRename={()=>renameAlbum(a)} onDelete={()=>deleteAlbum(a)} />)}
              </div>
            )}
          </div>

          {openAlbum && (
            <div className="gf-card" style={{ marginBottom: 14 }}>
              <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom: 10 }}>
                <div>
                  <button className="gf-chip" onClick={() => { setOpenAlbum(null); setAlbumItems([]); }}>← Voltar</button>
                  <h3 style={{ margin:'8px 0 2px', fontSize: 22, fontWeight: 800 }}>{openAlbum.name}</h3>
                  <p className="muted" style={{ margin:0 }}>{openAlbum.count} item(ns)</p>
                </div>
                <div style={{ display:'flex', gap:8 }}>
                  <button className="gf-chip" onClick={()=>renameAlbum(openAlbum)}>Renomear</button>
                  <button className="gf-chip" onClick={()=>deleteAlbum(openAlbum)} style={{ color:'#ff8a8a' }}>Apagar álbum</button>
                </div>
              </div>
              {albumLoading ? <p className="muted">Carregando...</p> : albumItems.length === 0 ? (
                <p className="muted">Álbum vazio. Vá em Fotos, toque em Selecionar, escolha as mídias e toque em "Adicionar ao álbum".</p>
              ) : (
                <div className="lib-list">
                  {albumItems.map(item => (
                    <div key={item.id} className="lib-row gf-lib-row" onClick={() => onOpen(item)} role="button" tabIndex={0}>
                      <div className="lib-thumb">
                        {item.kind === 'video'
                          ? <video src={api.mediaFileUrl(item.id)} muted playsInline preload="metadata" />
                          : <img src={api.mediaFileUrl(item.id)} alt="" loading="lazy" />}
                        {item.kind === 'video' && <span className="lib-play"><svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5l11 7-11 7z"/></svg></span>}
                      </div>
                      <div className="lib-meta">
                        <p className="lib-name" title={item.fileName}>{item.fileName || 'Sem nome'}</p>
                        <p className="lib-sub"><span className={kind-pill }>{item.kind === 'video' ? 'Vídeo' : 'Foto'}</span><span>{fmtBytes(item.sizeBytes || 0)}</span></p>
                      </div>
                      <div className="lib-actions">
                        <button className="icon-btn" title="Remover do álbum" onClick={(e)=>{ e.stopPropagation(); removeFromAlbum(item.id); }}>
                          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 12h14"/></svg>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="gf-card">
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', gap:10, flexWrap:'wrap', marginBottom: 10 }}>
              <div>
                <p className="page-kicker" style={{ marginBottom: 4 }}>Biblioteca</p>
                <h3 style={{ margin:0, fontSize: 20, fontWeight: 800 }}>Todas as mídias</h3>
              </div>
              <div className="gf-chips">
                {([['all', Tudo ()], ['photo', Fotos ()], ['video', Vídeos ()]] as const).map(([id, label]) => (
                  <button key={id} className={gf-chip } onClick={() => setFilter(id)}>{label}</button>
                ))}
              </div>
            </div>

            {loading ? (
              <div className="lib-list">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="lib-row skeleton" style={{ height: 74 }} />)}</div>
            ) : filtered.length === 0 ? (
              <div className="empty-state">
                <div className="empty-icon"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M4 7h16M7 7V5h10v2M7 7l1 12h8l1-12"/></svg></div>
                <h3>{q ? 'Nada encontrado' : 'Nenhum arquivo aqui'}</h3>
                <p>{q ? 'Nenhum resultado' : 'Envie fotos e vídeos para montar sua coleção.'}</p>
              </div>
            ) : (
              <div className="lib-list">
                {filtered.map((item) => <CloudRow key={item.id} item={item} onOpen={() => onOpen(item)} onDelete={() => onDelete(item)} />)}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

function AlbumCard({ album, onOpen, onRename, onDelete }: { album: Album; onOpen: ()=>void; onRename: ()=>void; onDelete: ()=>void }) {
  const cover = album.coverId ? (album.coverKind === 'video' ? null : api.mediaFileUrl(album.coverId)) : null;
  return (
    <div className="gf-card" style={{ padding: 0, overflow:'hidden', cursor:'pointer' }} onClick={onOpen} role="button" tabIndex={0}>
      <div style={{ aspectRatio:'1 / 1', background:'linear-gradient(135deg, rgba(143,150,255,.22), rgba(255,255,255,.04))', display:'flex', alignItems:'center', justifyContent:'center', overflow:'hidden' }}>
        {cover ? <img src={cover} alt="" style={{ width:'100%', height:'100%', objectFit:'cover' }} loading="lazy" />
          : <svg width="42" height="42" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" style={{ opacity:.6 }}><path d="M4 7h16v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V7Z"/><path d="M9 7 11 4h2l2 3"/></svg>}
      </div>
      <div style={{ padding: 10 }}>
        <div style={{ fontWeight: 800, fontSize: 14, whiteSpace:'nowrap', overflow:'hidden', textOverflow:'ellipsis' }}>{album.name}</div>
        <div className="muted" style={{ fontSize: 12 }}>{album.count} item(ns)</div>
        <div style={{ display:'flex', gap:6, marginTop:8 }}>
          <button className="gf-chip" style={{ padding:'6px 8px', fontSize:11 }} onClick={(e)=>{ e.stopPropagation(); onRename(); }}>Renomear</button>
          <button className="gf-chip" style={{ padding:'6px 8px', fontSize:11, color:'#ff8a8a' }} onClick={(e)=>{ e.stopPropagation(); onDelete(); }}>Apagar</button>
        </div>
      </div>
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
        <p className="lib-sub"><span className={kind-pill }>{isVideo ? 'Vídeo' : 'Foto'}</span><span>{fmtBytes(item.sizeBytes || 0)}</span><span>{new Date(item.createdAt).toLocaleDateString('pt-BR')}</span></p>
      </div>
      <div className="lib-actions">
        <a className="icon-btn" href={api.downloadUrl(item.id)} download={item.fileName} title="Baixar" aria-label="Baixar" onClick={(e) => e.stopPropagation()}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M12 3v12m0 0 4-4m-4 4-4-4"/><path d="M4 20h16"/></svg>
        </a>
        <button className="icon-btn danger" onClick={(e) => { e.stopPropagation(); onDelete(); }} title="Apagar" aria-label="Apagar">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="M5 7h14M9 7V5h6v2M8 7l1 12h6l1-12"/></svg>
        </button>
      </div>
    </div>
  );
}
