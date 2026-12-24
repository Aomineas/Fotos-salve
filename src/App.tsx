import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, clearToken, getToken } from './api';
import type { MediaItem, MediaKind, Stats, Toast, UploadState, User, View } from './types';
import { AuthPage } from './components/AuthPage';
import { Topbar } from './components/Topbar';
import { BottomNav } from './components/BottomNav';
import { ToastHost } from './components/ToastHost';
import { PhotosFeedView } from './components/PhotosFeedView';
import { CollectionsView } from './components/CollectionsView';
import { SettingsView } from './components/SettingsView';
import { UploadModal } from './components/UploadModal';
import { MediaViewer } from './components/MediaViewer';
import { UpdateBanner } from './components/UpdateBanner';
import { SplashScreen } from './components/SplashScreen';
import { applyTheme, getStoredTheme, type ThemeId } from './theme';
import type { UpdateInfo } from './update';

const emptyStats: Stats = { totalCount: 0, photosCount: 0, videosCount: 0, totalBytes: 0, photoBytes: 0, videoBytes: 0 };
const emptyUpload: UploadState = { isUploading: false, progress: 0, error: null, currentFileName: '', currentIndex: 0, total: 0 };
const toast = (type: Toast['type'], message: string): Toast => ({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, type, message });

export function App() {
  const [booting, setBooting] = useState(() => !!getToken());
  const [splashDone, setSplashDone] = useState(false);
  const [splashHide, setSplashHide] = useState(false);
  const [theme, setTheme] = useState<ThemeId>(() => getStoredTheme());
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [dbPersistent, setDbPersistent] = useState(true);
  const [quota, setQuota] = useState<{ limitBytes: number; usedBytes: number; remainingBytes: number; percent: number } | null>(null);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [view, setView] = useState<View>('photos');
  const [search, setSearch] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDefaultKind, setUploadDefaultKind] = useState<MediaKind>('photo');
  const [uploadState, setUploadState] = useState<UploadState>(emptyUpload);
  const [viewerItem, setViewerItem] = useState<MediaItem | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [refreshing, setRefreshing] = useState(false);
  const [manualUpdate, setManualUpdate] = useState<UpdateInfo | null>(null);
  const [albumModalOpen, setAlbumModalOpen] = useState(false);
  const [albumName, setAlbumName] = useState('');
  const [albumPicked, setAlbumPicked] = useState<Record<string, boolean>>({});
  const [albumCreating, setAlbumCreating] = useState(false);
  const [pullY, setPullY] = useState(0);
  const mainRef = useRef<HTMLElement | null>(null);
  const touchStartYRef = useRef<number | null>(null);
  const touchStartXRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullModeRef = useRef<'down' | 'up' | null>(null);

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => {
    const t1 = window.setTimeout(() => setSplashHide(true), 5200);
    const t2 = window.setTimeout(() => setSplashDone(true), 5800);
    return () => { window.clearTimeout(t1); window.clearTimeout(t2); };
  }, []);
  const handleThemeChange = useCallback((id: ThemeId) => { setTheme(id); applyTheme(id); }, []);

  const notify = useCallback((type: Toast['type'], message: string) => {
    const t = toast(type, message);
    setToasts(p => [...p, t]);
    window.setTimeout(() => setToasts(p => p.filter(x => x && x.id !== t.id)), 3800);
  }, []);

  const refreshMedia = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false;
    if (!silent) setLoadingMedia(true);
    try {
      const [mediaRes, statsRes] = await Promise.all([api.listMedia(), api.stats().catch(() => null as any)]);
      const safeItems = Array.isArray(mediaRes?.items) ? mediaRes.items.filter((x: any) => x && x.id) : [];
      setItems(safeItems as any);
      const st = (statsRes as any)?.stats || (statsRes as any) || (mediaRes as any).stats || emptyStats;
      setStats(st);
      const persistent = (statsRes as any)?.persistent;
      if (persistent !== undefined) setDbPersistent(!!persistent);
      const q = (statsRes as any)?.quota;
      if (q) setQuota(q);
      else {
        const used = Number(st?.totalBytes || 0);
        const limit = 50 * 1024 * 1024 * 1024;
        setQuota({ limitBytes: limit, usedBytes: used, remainingBytes: Math.max(0, limit - used), percent: Math.min(100, (used / limit) * 100) });
      }
      return true;
    } catch (err: any) {
      if (err?.status === 401) { clearToken(); setUser(null); setItems([]); setStats(emptyStats); notify('info', 'Sessão expirada. Faça login novamente.'); }
      else if (!silent) { notify('error', err?.message || 'Falha ao carregar sua biblioteca.'); }
      return false;
    } finally { if (!silent) setLoadingMedia(false); }
  }, [notify]);

  const loadMedia = useCallback(async () => { await refreshMedia(); }, [refreshMedia]);

  const handleRefresh = useCallback(async () => {
    if (refreshing) return;
    setRefreshing(true);
    try { await refreshMedia({ silent: true }); notify('success', 'Biblioteca atualizada.'); }
    finally { setRefreshing(false); setPullY(0); pullingRef.current = false; }
  }, [refreshMedia, refreshing, notify]);

  const onTouchStartMain = (e: any) => {
    if (refreshing) return;
    const t = e.touches?.[0]; if (!t) return;
    touchStartYRef.current = t.clientY; touchStartXRef.current = t.clientX;
    pullingRef.current = true; pullModeRef.current = null;
  };
  const onTouchMoveMain = (e: any) => {
    if (!pullingRef.current || touchStartYRef.current == null || touchStartXRef.current == null) return;
    const t = e.touches?.[0]; if (!t) return;
    const el = mainRef.current;
    const scrollTop = el?.scrollTop ?? window.scrollY ?? 0;
    const maxScroll = el ? (el.scrollHeight - el.clientHeight) : Math.max(0, (document.documentElement.scrollHeight - window.innerHeight - window.scrollY));
    const atTop = scrollTop <= 4;
    const atBottom = maxScroll <= 8 || (el ? el.scrollHeight <= el.clientHeight + 8 : false);
    const dy = t.clientY - touchStartYRef.current;
    const dx = Math.abs(t.clientX - touchStartXRef.current);
    if (dx > 50) { if (pullY !== 0) setPullY(0); return; }
    if (atTop && dy > 0) {
      if (pullModeRef.current == null) pullModeRef.current = 'down';
      if (pullModeRef.current !== 'down') { if (pullY !== 0) setPullY(0); return; }
      const damped = Math.min(92, Math.max(0, dy * 0.45));
      setPullY(damped); if (damped > 8) e.preventDefault?.(); return;
    }
    if (atBottom && dy < 0) {
      if (pullModeRef.current == null) pullModeRef.current = 'up';
      if (pullModeRef.current !== 'up') { if (pullY !== 0) setPullY(0); return; }
      const damped = Math.min(92, Math.max(0, Math.abs(dy) * 0.35));
      setPullY(damped); if (damped > 8) e.preventDefault?.(); return;
    }
    if (pullY !== 0) setPullY(0);
  };
  const onTouchEndMain = () => {
    if (!pullingRef.current) return;
    if (pullY >= 62) void handleRefresh(); else setPullY(0);
    pullingRef.current = false; pullModeRef.current = null; touchStartYRef.current = null; touchStartXRef.current = null;
  };

  useEffect(() => {
    const token = getToken();
    if (!token) { setBooting(false); return; }
    (async () => {
      try { const r = await api.me(); setUser(r.user); await loadMedia(); }
      catch { clearToken(); }
      finally { setBooting(false); }
    })();
  }, [loadMedia]);

  const openUpload = (kind: MediaKind) => { setUploadDefaultKind(kind); setUploadOpen(true); setUploadState(emptyUpload); };

  const openCreateAlbum = () => {
    setAlbumName('');
    setAlbumPicked({});
    setAlbumModalOpen(true);
  };

  const toggleAlbumPick = (id: string) => {
    setAlbumPicked((prev) => {
      const next = { ...prev };
      if (next[id]) delete next[id]; else next[id] = true;
      return next;
    });
  };

  const submitCreateAlbum = async () => {
    const name = albumName.trim();
    if (!name) { pushToast('error', 'Digite um nome para o álbum.'); return; }
    const ids = Object.keys(albumPicked);
    if (ids.length === 0) { pushToast('error', 'Selecione pelo menos uma foto.'); return; }
    setAlbumCreating(true);
    try {
      await api.createAlbum(name, ids);
      setAlbumModalOpen(false);
      setAlbumName('');
      setAlbumPicked({});
      pushToast('success', `Álbum "${name}" criado com ${ids.length} item(ns).`);
      setView('collections');
      await refreshAll(false);
    } catch (e: any) {
      pushToast('error', e?.message || 'Não foi possível criar o álbum.');
    } finally {
      setAlbumCreating(false);
    }
  };

  const handleUpload = async (files: File[], kind: MediaKind) => {
    if (!files.length) return;
    setUploadState({ isUploading: true, progress: 0, error: null, currentFileName: files[0].name, currentIndex: 0, total: files.length });
    try {
      let completed = 0;
      for (const file of files) {
        completed += 1;
        setUploadState(s => ({ ...s, isUploading: true, error: null, currentFileName: file.name, currentIndex: completed, total: files.length }));
        await api.uploadMedia(file, kind, (p) => {
          const overall = Math.round(((completed - 1) + (p / 100)) / files.length * 100);
          setUploadState(s => ({ ...s, progress: overall }));
        });
      }
      setUploadState({ isUploading: false, progress: 100, error: null, currentFileName: '', currentIndex: files.length, total: files.length });
      notify('success', files.length === 1 ? 'Arquivo enviado para a nuvem.' : `${files.length} arquivos enviados para a nuvem.`);
      setUploadOpen(false);
      await refreshMedia({ silent: true });
    } catch (err: any) {
      const msg = err?.status === 409 ? 'Esse arquivo já está salvo na nuvem.' : (err?.message || 'Falha ao enviar arquivo.');
      setUploadState(s => ({ ...s, isUploading: false, error: msg }));
      notify('error', msg);
    }
  };

  const handleDelete = async (item: MediaItem) => {
    const ok = window.confirm(`Apagar "${(item as any).fileName || item.name || 'arquivo'}"? Essa ação não pode ser desfeita.`);
    if (!ok) return;
    try {
      await api.removeMedia(item.id);
      setItems(prev => prev.filter(x => x && x.id !== item.id));
      await refreshMedia({ silent: true });
      if (viewerItem?.id === item.id) setViewerItem(null);
      notify('success', 'Arquivo apagado.');
    } catch (err: any) {
      notify('error', err?.message || 'Não foi possível apagar o arquivo.');
    }
  };

  const handleDeleteMany = async (ids: string[]) => {
    const unique = Array.from(new Set((ids || []).filter(Boolean))).slice(0, 50);
    if (!unique.length) return;
    try {
      const r = await api.deleteMany(unique);
      setItems(prev => prev.filter(x => x && !unique.includes(x.id)));
      await refreshMedia({ silent: true });
      if (viewerItem && unique.includes(viewerItem.id)) setViewerItem(null);
      if (r.failed.length) notify('error', `${r.deleted} apagado(s), ${r.failed.length} falharam.`);
      else notify('success', `${r.deleted} item(ns) apagado(s).`);
    } catch (err: any) {
      notify('error', err?.message || 'Não foi possível apagar os itens.');
    }
  };

  const handleLogout = () => { clearToken(); setUser(null); setItems([]); setViewerItem(null); setUploadOpen(false); setSearch(''); setView('photos'); notify('info', 'Você saiu da conta.'); };

  const viewerList = useMemo(() => {
    const safe = (items || []).filter((i): i is MediaItem => !!i && !!(i as any).id);
    const q = (search || '').trim().toLowerCase();
    return q ? safe.filter(i => ((i as any).fileName || (i as any).name || '').toLowerCase().includes(q)) : safe;
  }, [items, search]);

  const openViewer = (item: MediaItem) => setViewerItem(item);
  const navViewer = (dir: -1 | 1) => {
    if (!viewerItem) return;
    const idx = viewerList.findIndex(i => i && i.id === viewerItem.id);
    if (idx < 0) return;
    const next = viewerList[idx + dir];
    if (next) setViewerItem(next);
  };

  if (booting) {
    return (
      <div className="boot-screen">
        <div className="boot-brand">
          <div className="brand-logo" aria-hidden="true">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z" />
              <circle cx="12" cy="13" r="4" />
            </svg>
          </div>
          <h1>Fotos Salve</h1>
          <p>Carregando seu espaço...</p>
        </div>
        <div className="boot-bar"><div className="boot-bar-fill" /></div>
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <AuthPage onAuthenticated={(u) => { setUser(u); void loadMedia(); notify('success', `Bem-vindo(a), ${u.name.split(' ')[0]}!`); }} />
        <ToastHost toasts={toasts} />
      </>
    );
  }

  const content = (() => {
    if (view === 'collections') return (
      <CollectionsView
        items={items} loading={loadingMedia} onOpen={openViewer} onDelete={handleDelete}
        onUpload={(kind) => openUpload(kind)} search={search} cloudItems={items}
        onUploadFiles={async (files, kind) => { await handleUpload(files, kind); }}
        onRefreshCloud={async () => { await refreshMedia({ silent: true }); }} quota={quota}
      />
    );
    if (view === 'settings') return <SettingsView user={user} stats={stats} onUserUpdate={setUser} onNotify={notify} onLogout={handleLogout} onUpdateFound={(info) => setManualUpdate(info)} theme={theme} onThemeChange={handleThemeChange} />;
    return <PhotosFeedView items={items} loading={loadingMedia} onOpen={openViewer} onDelete={handleDelete} onDeleteMany={handleDeleteMany} onUpload={() => openUpload('photo')} search={search} quota={quota} />;
  })();

  return (
    <div className="app-shell">
      {!splashDone && <SplashScreen hide={splashHide} />}
      <Topbar user={user} view={view} search={search} onSearch={setSearch} onNavigate={(v) => setView(v)} onRefresh={() => void handleRefresh()} refreshing={refreshing} />
      <main className="app-main main-gf" ref={mainRef} onTouchStart={onTouchStartMain} onTouchMove={onTouchMoveMain} onTouchEnd={onTouchEndMain} onTouchCancel={() => { pullingRef.current = false; setPullY(0); }}>
        {!dbPersistent && (<div className="persist-warn">Atenção: o servidor está sem banco persistente (DATABASE_URL). As fotos podem sumir em reinícios/deploys. Configure o DATABASE_URL no Render e faça redeploy.</div>)}
        <div className={`pull-refresh ${pullY > 0 || refreshing ? 'visible' : ''}`} style={{ height: `${refreshing ? 56 : pullY}px` }} aria-hidden={!refreshing && pullY <= 0}>
          <div className={`pull-refresh-inner ${pullY >= 62 ? 'ready' : ''} ${refreshing ? 'loading' : ''}`}>
            <span className="pull-refresh-spinner" />
            <span className="pull-refresh-text">{refreshing ? 'Atualizando...' : (pullY >= 62 ? 'Solte para atualizar' : 'Puxe para atualizar')}</span>
          </div>
        </div>
        {content}
      </main>
      <BottomNav view={view} onNavigate={(v) => { setView(v); }} onOpenUpload={() => openUpload('photo')} onCreateAlbum={openCreateAlbum} />
      <UploadModal isOpen={uploadOpen} onClose={() => { if (!uploadState.isUploading) setUploadOpen(false); }} onUpload={handleUpload} defaultKind={uploadDefaultKind} uploadState={uploadState} />
      {albumModalOpen && (
        <div className="modal-overlay" role="dialog" aria-modal="true" onClick={() => { if (!albumCreating) setAlbumModalOpen(false); }}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 760, width: 'min(96vw, 760px)' }}>
            <div className="modal-head">
              <div>
                <h2 style={{ margin: 0 }}>Criar álbum</h2>
                <p className="muted" style={{ margin: '4px 0 0' }}>Escolha as fotos que já estão aqui para montar o álbum.</p>
              </div>
              <button className="btn-ghost" onClick={() => { if (!albumCreating) setAlbumModalOpen(false); }}>Fechar</button>
            </div>
            <div style={{ padding: '0 16px 12px' }}>
              <label style={{ display: 'block', fontSize: 13, color: '#6b7a83', marginBottom: 6 }}>Nome do álbum</label>
              <input
                value={albumName}
                onChange={(e) => setAlbumName(e.target.value)}
                placeholder="Ex.: Viagem, Família, Trabalho"
                style={{ width: '100%', padding: '12px 14px', borderRadius: 12, border: '1px solid rgba(0,0,0,.12)', background: 'transparent', color: 'inherit' }}
                maxLength={60}
              />
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="muted" style={{ fontSize: 13 }}>{Object.keys(albumPicked).length} selecionada(s)</span>
                <span className="muted" style={{ fontSize: 12 }}>Toque nas fotos para selecionar</span>
              </div>
            </div>
            <div style={{ padding: '0 16px 16px', maxHeight: '52vh', overflow: 'auto' }}>
              {items.length === 0 ? (
                <div className="muted" style={{ padding: 24, textAlign: 'center' }}>Você ainda não tem mídias. Envie algumas fotos primeiro.</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(110px, 1fr))', gap: 10 }}>
                  {items.map((it) => {
                    const sel = !!albumPicked[it.id];
                    const thumb = it.thumbUrl || (it.kind === 'photo' ? (it.url || '') : '');
                    return (
                      <button key={it.id} onClick={() => toggleAlbumPick(it.id)} style={{ position: 'relative', padding: 0, border: sel ? '2px solid #4f8cff' : '2px solid transparent', borderRadius: 12, overflow: 'hidden', background: '#1a1f24', aspectRatio: '1/1', cursor: 'pointer' }} title={it.originalName}>
                        {thumb ? <img src={thumb} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} loading="lazy" /> : <div style={{ width: '100%', height: '100%', display: 'grid', placeItems: 'center', color: '#9aa' }}>{it.kind === 'video' ? '🎬' : '🖼️'}</div>}
                        {it.kind === 'video' && <span style={{ position: 'absolute', left: 6, bottom: 6, fontSize: 11, background: 'rgba(0,0,0,.55)', color: '#fff', padding: '2px 6px', borderRadius: 999 }}>Vídeo</span>}
                        <span style={{ position: 'absolute', top: 6, right: 6, width: 22, height: 22, borderRadius: 999, border: '2px solid #fff', background: sel ? '#4f8cff' : 'rgba(0,0,0,.25)', display: 'grid', placeItems: 'center', color: '#fff', fontSize: 13, fontWeight: 700 }}>{sel ? '✓' : ''}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
            <div style={{ padding: '12px 16px 16px', display: 'flex', justifyContent: 'flex-end', gap: 10, borderTop: '1px solid rgba(255,255,255,.06)' }}>
              <button className="btn-ghost" onClick={() => { if (!albumCreating) setAlbumModalOpen(false); }} disabled={albumCreating}>Cancelar</button>
              <button className="btn-primary" onClick={submitCreateAlbum} disabled={albumCreating || !albumName.trim() || Object.keys(albumPicked).length === 0}>
                {albumCreating ? 'Criando...' : 'Criar álbum'}
              </button>
            </div>
          </div>
        </div>
      )}
      {viewerItem && (<MediaViewer item={viewerItem} items={viewerList} onClose={() => setViewerItem(null)} onPrev={() => navViewer(-1)} onNext={() => navViewer(1)} onDelete={handleDelete} />)}
      <UpdateBanner manualInfo={manualUpdate} onManualHandled={() => setManualUpdate(null)} />
      <ToastHost toasts={toasts} />
    </div>
  );
}
