import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, clearToken, getToken } from './api';
import type { MediaItem, MediaKind, Stats, Toast, UploadState, User, View } from './types';
import { AuthPage } from './components/AuthPage';
import { Sidebar } from './components/Sidebar';
import { Topbar } from './components/Topbar';
import { ToastHost } from './components/ToastHost';
import { HomeView } from './components/HomeView';
import { PhotosView } from './components/PhotosView';
import { VideosView } from './components/VideosView';
import { LibraryView } from './components/LibraryView';
import { DeviceView } from './components/DeviceView';
import { SettingsView } from './components/SettingsView';
import { UploadModal } from './components/UploadModal';
import { MediaViewer } from './components/MediaViewer';

const emptyStats: Stats = { totalCount: 0, photosCount: 0, videosCount: 0, totalBytes: 0, photoBytes: 0, videoBytes: 0 };
const emptyUpload: UploadState = { isUploading: false, progress: 0, error: null, currentFileName: '', currentIndex: 0, total: 0 };
const toast = (type: Toast['type'], message: string): Toast => ({ id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`, type, message });

interface BeforeInstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>; }

export function App() {
  const [booting, setBooting] = useState(true);
  const [user, setUser] = useState<User | null>(null);
  const [items, setItems] = useState<MediaItem[]>([]);
  const [stats, setStats] = useState<Stats>(emptyStats);
  const [storageReady, setStorageReady] = useState(true);
  const [loadingMedia, setLoadingMedia] = useState(false);
  const [view, setView] = useState<View>('home');
  const [search, setSearch] = useState('');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [uploadDefaultKind, setUploadDefaultKind] = useState<MediaKind>('photo');
  const [uploadState, setUploadState] = useState<UploadState>(emptyUpload);
  const [viewerItem, setViewerItem] = useState<MediaItem | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);

  const notify = useCallback((type: Toast['type'], message: string) => {
    const t = toast(type, message);
    setToasts(p => [...p, t]);
    window.setTimeout(() => setToasts(p => p.filter(x => x.id !== t.id)), 3800);
  }, []);

  useEffect(() => {
    const check = () => {
      const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true;
      setIsStandalone(standalone);
    };
    check();
    const onBeforeInstall = (e: Event) => { e.preventDefault(); setInstallPrompt(e as BeforeInstallPromptEvent); };
    const onInstalled = () => { setInstallPrompt(null); setIsStandalone(true); notify('success', 'App instalado com sucesso!'); };
    window.addEventListener('beforeinstallprompt', onBeforeInstall);
    window.addEventListener('appinstalled', onInstalled);
    window.matchMedia('(display-mode: standalone)').addEventListener?.('change', check);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstall);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [notify]);

  const handleInstallApp = useCallback(async () => {
    if (!installPrompt) {
      notify('info', 'Para instalar: abra o menu do navegador e toque em "Instalar app" ou "Adicionar à tela inicial".');
      return;
    }
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === 'accepted') { setInstallPrompt(null); }
    } catch {
      notify('error', 'Não foi possível iniciar a instalação.');
    }
  }, [installPrompt, notify]);

  const refreshMedia = useCallback(async (opts?: { silent?: boolean }) => {
    const silent = opts?.silent ?? false;
    if (!silent) setLoadingMedia(true);
    try {
      const res = await api.listMedia();
      setItems(res.items || []);
      setStats(res.stats || emptyStats);
      setStorageReady((res as any).storageReady !== false);
      return true;
    } catch (err: any) {
      if (err?.status === 401) {
        clearToken(); setUser(null); setItems([]); setStats(emptyStats);
        notify('info', 'Sessão expirada. Faça login novamente.');
      } else if (!silent) {
        notify('error', err?.message || 'Falha ao carregar sua biblioteca.');
      }
      return false;
    } finally {
      if (!silent) setLoadingMedia(false);
    }
  }, [notify]);

  const loadMedia = useCallback(async () => { await refreshMedia(); }, [refreshMedia]);

  useEffect(() => {
    let alive = true;
    (async () => {
      const token = getToken();
      if (!token) { if (alive) setBooting(false); return; }
      try {
        const res = await api.me();
        if (!alive) return;
        setUser(res.user);
      } catch { clearToken(); if (alive) setUser(null); }
      finally { if (alive) setBooting(false); }
    })();
    return () => { alive = false; };
  }, []);

  useEffect(() => { if (user) loadMedia(); }, [user, loadMedia]);

  const handleLogout = () => {
    clearToken();
    setUser(null); setItems([]); setStats(emptyStats);
    setViewerItem(null); setUploadOpen(false); setSidebarOpen(false); setSearch(''); setView('home');
    notify('info', 'Você saiu da conta.');
  };

  const openUpload = (kind: MediaKind = 'photo') => {
    setUploadDefaultKind(kind);
    setUploadOpen(true);
  };

  const handleUpload = async (files: File[], kind: MediaKind) => {
    if (!files.length) return;
    if (!storageReady) {
      notify('error', 'O armazenamento em nuvem está indisponível no momento. Tente novamente em instantes.');
      return;
    }
    setUploadState({ isUploading: true, progress: 0, error: null, currentFileName: '', currentIndex: 0, total: files.length });
    const uploaded: MediaItem[] = [];
    const errors: string[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      setUploadState(s => ({ ...s, currentIndex: i + 1, currentFileName: file.name, progress: Math.round((i / files.length) * 100) }));
      try {
        const res = await api.upload(file);
        if (res.item) uploaded.push(res.item);
      } catch (err: any) {
        errors.push(`${file.name}: ${err?.message || 'falha no envio'}`);
      }
    }
    if (uploaded.length) {
      // Atualização automática da galeria após upload (fonte da verdade = servidor)
      const ok = await refreshMedia({ silent: true });
      if (!ok) {
        setItems(prev => {
          const seen = new Set(prev.map(p => p.id));
          return [...uploaded.filter(u => !seen.has(u.id)), ...prev].sort((a, b) => +new Date((b as any).createdAt || (b as any).dateUploaded || 0) - +new Date((a as any).createdAt || (a as any).dateUploaded || 0));
        });
      }
    }
    setUploadState({ isUploading: false, progress: 100, error: errors.length ? errors.slice(0, 2).join(' | ') : null, currentFileName: '', currentIndex: files.length, total: files.length });
    if (uploaded.length && !errors.length) { notify('success', `${uploaded.length} arquivo(s) enviado(s) com sucesso!`); setUploadOpen(false); }
    else if (uploaded.length) notify('info', `${uploaded.length} enviado(s), ${errors.length} com falha.`);
    else if (errors.length) notify('error', errors[0] || 'Falha no envio.');
  };

  const handleDelete = async (item: MediaItem) => {
    if (!confirm(`Apagar "${item.fileName}"? Essa ação não pode ser desfeita.`)) return;
    try {
      await api.deleteMedia(item.id);
      setItems(prev => prev.filter(i => i.id !== item.id));
      setStats(prev => {
        const isPhoto = item.kind === 'photo';
        const bytes = item.size || 0;
        return {
          totalCount: Math.max(0, prev.totalCount - 1),
          photosCount: Math.max(0, prev.photosCount - (isPhoto ? 1 : 0)),
          videosCount: Math.max(0, prev.videosCount - (!isPhoto ? 1 : 0)),
          totalBytes: Math.max(0, prev.totalBytes - bytes),
          photoBytes: Math.max(0, (prev.photoBytes || 0) - (isPhoto ? bytes : 0)),
          videoBytes: Math.max(0, (prev.videoBytes || 0) - (!isPhoto ? bytes : 0)),
        };
      });
      if (viewerItem?.id === item.id) setViewerItem(null);
      notify('success', 'Arquivo apagado.');
    } catch (err: any) { notify('error', err?.message || 'Não foi possível apagar o arquivo.'); }
  };

  const viewerList = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = q ? items.filter(i => i.fileName.toLowerCase().includes(q)) : items;
    if (view === 'photos') return filtered.filter(i => i.kind === 'photo');
    if (view === 'videos') return filtered.filter(i => i.kind === 'video');
    return filtered;
  }, [items, view, search]);

  const openViewer = (item: MediaItem) => setViewerItem(item);
  const navViewer = (dir: -1 | 1) => {
    if (!viewerItem) return;
    const idx = viewerList.findIndex(i => i.id === viewerItem.id);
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
        <AuthPage onAuthenticated={(u) => { setUser(u); notify('success', `Bem-vindo(a), ${u.name.split(' ')[0]}!`); }} />
        <ToastHost toasts={toasts} />
      </>
    );
  }

  const content = (() => {
    if (view === 'photos') return <PhotosView items={items} loading={loadingMedia} onOpen={openViewer} onDelete={handleDelete} onUpload={() => openUpload('photo')} search={search} />;
    if (view === 'videos') return <VideosView items={items} loading={loadingMedia} onOpen={openViewer} onDelete={handleDelete} onUpload={() => openUpload('video')} search={search} />;
    if (view === 'library') return <LibraryView items={items} loading={loadingMedia} onOpen={openViewer} onDelete={handleDelete} onUpload={() => openUpload('photo')} search={search} />;
        if (view === 'device') return <DeviceView cloudItems={items} storageReady={storageReady} onNotify={notify} onUploadFiles={async (files, kind) => { await handleUpload(files, kind); }} />;
    if (view === 'settings') return <SettingsView user={user} stats={stats} onUserUpdate={setUser} onNotify={notify} onLogout={handleLogout} />;
    return <HomeView items={items} loading={loadingMedia} onOpen={openViewer} onDelete={handleDelete} onNavigatePhotos={() => setView('photos')} onNavigateVideos={() => setView('videos')} onUpload={() => openUpload('photo')} search={search} />;
  })();

  return (
    <div className={`shell ${sidebarOpen ? 'sidebar-open' : ''}`}>
      <Topbar
        user={user}
        view={view}
        search={search}
        onSearch={setSearch}
        onToggleSidebar={() => setSidebarOpen(v => !v)}
        onNavigate={(v) => { setView(v); setSidebarOpen(false); }}
        onOpenUpload={() => openUpload(view === 'videos' ? 'video' : 'photo')}
        onLogout={handleLogout}
        canInstall={!isStandalone}
        onInstall={handleInstallApp}
      />
      <Sidebar
        view={view}
        onNavigate={(v) => { setView(v); setSidebarOpen(false); }}
        open={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        user={user}
        stats={stats}
        canInstall={!isStandalone}
        onInstall={handleInstallApp}
      />
      <main className="main">
        {content}
      </main>

      <UploadModal
        isOpen={uploadOpen}
        onClose={() => { if (!uploadState.isUploading) setUploadOpen(false); }}
        onUpload={handleUpload}
        defaultKind={uploadDefaultKind}
        uploadState={uploadState}
      />

      {viewerItem && (
        <MediaViewer
          item={viewerItem}
          items={viewerList}
          onClose={() => setViewerItem(null)}
          onPrev={() => navViewer(-1)}
          onNext={() => navViewer(1)}
          onDelete={handleDelete}
        />
      )}

      <ToastHost toasts={toasts} />
    </div>
  );
}
