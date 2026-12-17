import { useEffect } from 'react';
import type { View, User, Stats } from '../types';

interface Props {
  view: View;
  onNavigate: (v: View) => void;
  open: boolean;
  onClose: () => void;
  user: User;
  stats: Stats;
  canInstall?: boolean;
  onInstall?: () => void;
}

const navItems: { id: View; label: string; icon: string }[] = [
  { id: 'home', label: 'Início', icon: 'home' },
  { id: 'photos', label: 'Fotos', icon: 'photo' },
  { id: 'videos', label: 'Vídeos', icon: 'video' },
  { id: 'library', label: 'Biblioteca', icon: 'library' },
  { id: 'device', label: 'Meu celular', icon: 'device' },
];

function Icon({ name }: { name: string }) {
  const common = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'home': return <svg {...common}><path d="M3 10.5L12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/></svg>;
    case 'photo': return <svg {...common}><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.2"/><path d="M21 16l-5.2-5.2L6 20"/></svg>;
    case 'video': return <svg {...common}><rect x="3" y="5" width="14" height="14" rx="2.5"/><path d="M17 9l4-2v10l-4-2z"/><path d="M9 9l4 3-4 3z"/></svg>;
    case 'library': return <svg {...common}><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v14H6.5A2.5 2.5 0 0 1 4 15.5z"/><path d="M4 6.5v9A2.5 2.5 0 0 1 6.5 13H20"/></svg>;
    case 'device': return <svg {...common}><rect x="7" y="2.5" width="10" height="19" rx="2.2"/><path d="M10 17h4"/></svg>;
    case 'settings': return <svg {...common}><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path d="M19 12a7 7 0 0 0-.1-1l2.1-1.6-1.8-3.1-2.5 1a7 7 0 0 0-1.7-1l-.4-2.7h-3.6l-.4 2.7a7 7 0 0 0-1.7 1l-2.5-1-1.8 3.1L5.1 11a7 7 0 0 0 0 2l-2.1 1.6 1.8 3.1 2.5-1c.5.4 1.1.8 1.7 1l.4 2.7h3.6l.4-2.7c.6-.2 1.2-.6 1.7-1l2.5 1 1.8-3.1L18.9 13c.1-.3.1-.7.1-1Z"/></svg>;
    case 'cloud': return <svg {...common}><path d="M7 18h10a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.7 1.5A3.5 3.5 0 0 0 7 18Z"/></svg>;
    case 'download': return <svg {...common}><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 19h14"/></svg>;
    default: return null;
  }
}

function fmtBytes(bytes: number) {
  if (!bytes) return '0 B';
  const k = 1024; const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
}

export function Sidebar({ view, onNavigate, open, onClose, user, stats, canInstall, onInstall }: Props) {
  const go = (v: View) => { onNavigate(v); onClose(); };
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  return (
    <>
      {open && <div className="sidebar-overlay show" onClick={onClose} aria-hidden="true" />}
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Menu lateral" aria-hidden={!open}>
        <div className="sidebar-head">
          <span className="sidebar-head-title">Menu</span>
          <button className="icon-btn sidebar-close" onClick={onClose} aria-label="Fechar menu">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
          </button>
        </div>

        <nav className="sidebar-section">
          {navItems.map((item) => (
            <button key={item.id} className={`sidebar-item ${view === item.id ? 'active' : ''}`} onClick={() => go(item.id)}>
              <span className="sidebar-icon"><Icon name={item.icon} /></span>
              <span className="sidebar-label">{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-divider" />

        <div className="sidebar-section">
          <p className="sidebar-section-title">Você</p>
          <button className={`sidebar-item ${view === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}>
            <span className="sidebar-icon"><Icon name="settings" /></span>
            <span className="sidebar-label">Configurações</span>
          </button>
          {canInstall && onInstall && (
            <button className="sidebar-item install-item" onClick={() => { onInstall(); onClose(); }}>
              <span className="sidebar-icon"><Icon name="download" /></span>
              <span className="sidebar-label">Instalar app</span>
              <span className="install-badge">Android</span>
            </button>
          )}
        </div>

        <div className="sidebar-footer">
          <div className="storage-mini">
            <div className="storage-mini-top">
              <span className="storage-mini-label"><Icon name="cloud" /> <span style={{marginLeft:8}}>Nuvem</span></span>
              <span className="storage-dot ok" />
            </div>
            <div className="storage-mini-bar">
              <div className="storage-mini-fill" style={{ width: '100%' }} />
            </div>
            <p className="storage-mini-text">{stats.totalCount} itens · {fmtBytes(stats.totalBytes)}</p>
            <p className="storage-mini-text" style={{ marginTop: 6, color: '#7ee2be' }}>
              Armazenamento em nuvem ativo
            </p>
            <p className="storage-mini-text" style={{ marginTop: 4, color: '#8f98aa', fontSize: 11 }}>
              {user.name}
            </p>
          </div>
        </div>
      </aside>
    </>
  );
}

