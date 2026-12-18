import { useEffect } from 'react';
import type { View, User, Stats } from '../types';

interface Quota { limitBytes: number; usedBytes: number; remainingBytes: number; percent: number; }
interface Props {
  view: View;
  onNavigate: (v: View) => void;
  open: boolean;
  onClose: () => void;
  user: User;
  stats: Stats;
  quota?: Quota | null;
  canInstall?: boolean;
  onInstall?: () => void;
}

const navItems: { id: View; label: string; icon: string; hint: string }[] = [
  { id: 'home', label: 'Início', icon: 'home', hint: 'Visão geral e recentes' },
  { id: 'photos', label: 'Fotos', icon: 'photo', hint: 'Suas imagens salvas' },
  { id: 'videos', label: 'Vídeos', icon: 'video', hint: 'Seus vídeos na nuvem' },
  { id: 'library', label: 'Biblioteca', icon: 'library', hint: 'Tudo organizado' },
  { id: 'device', label: 'Meu celular', icon: 'device', hint: 'Importar do aparelho' },
];

function Icon({ name }: { name: string }) {
  const c = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'home': return <svg {...c}><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.8V21h14V9.8"/></svg>;
    case 'photo': return <svg {...c}><rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.3" fill="currentColor" stroke="none"/><path d="m21 16-5.2-5.2a1 1 0 0 0-1.42 0L5 20"/></svg>;
    case 'video': return <svg {...c}><rect x="2.5" y="6" width="13" height="12" rx="2.5"/><path d="m15.5 10 5-3v10l-5-3z" fill="currentColor" stroke="none"/></svg>;
    case 'library': return <svg {...c}><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v14H6.5A2.5 2.5 0 0 1 4 15.5z"/><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v2.5H6.5A2.5 2.5 0 0 0 4 9z"/></svg>;
    case 'device': return <svg {...c}><rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M10 17h4"/></svg>;
    case 'cloud': return <svg {...c}><path d="M7 18h10a4 4 0 0 0 .5-7.97A6 6 0 0 0 5.7 8.1 3.8 3.8 0 0 0 7 18z"/></svg>;
    case 'close': return <svg {...c}><path d="M6 6l12 12M18 6 6 18"/></svg>;
    case 'download': return <svg {...c}><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 19h14"/></svg>;
    case 'spark': return <svg {...c}><path d="m12 3 1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8L12 3z"/></svg>;
    default: return null;
  }
}

function fmtBytes(n: number) {
  if (!Number.isFinite(n) || n <= 0) return '0 B';
  const k = 1024; const u = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.min(Math.floor(Math.log(n) / Math.log(k)), u.length - 1);
  return `${(n / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${u[i]}`;
}

export function Sidebar({ view, onNavigate, open, onClose, user, stats, quota, canInstall, onInstall }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const limit = quota?.limitBytes ?? (15 * 1024 * 1024 * 1024);
  const used = Math.max(0, quota?.usedBytes ?? stats.totalBytes ?? 0);
  const remaining = Math.max(0, quota?.remainingBytes ?? (limit - used));
  const percent = Math.min(100, Math.max(0, quota?.percent ?? (limit > 0 ? (used / limit) * 100 : 0)));
  const barColor = percent >= 90 ? '#ff7b7b' : percent >= 70 ? '#ffbe5c' : '#6c8cff';
  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase();

  return (
    <>
      <div className={`sidebar-overlay ${open ? 'show' : ''}`} onClick={onClose} aria-hidden="true" />
      <aside className={`sidebar ${open ? 'open' : ''}`} aria-label="Menu principal" aria-hidden={!open}>
        <div className="sidebar-head">
          <div className="sidebar-head-left">
            <div className="sidebar-head-badge"><Icon name="cloud" /></div>
            <div>
              <p className="sidebar-head-title">Fotos Salve</p>
              <p className="sidebar-head-sub">Seu espaço na nuvem</p>
            </div>
          </div>
          <button className="sidebar-close-btn" onClick={onClose} aria-label="Fechar menu">
            <Icon name="close" />
          </button>
        </div>

        <div className="sidebar-profile-card">
          <div className="sidebar-profile-avatar">{initial}</div>
          <div className="sidebar-profile-meta">
            <span className="sidebar-profile-name">{user.name || 'Sua conta'}</span>
            <span className="sidebar-profile-email">{user.email}</span>
          </div>
        </div>

        <div className="sidebar-section">
          <p className="sidebar-section-label">Navegação</p>
          <nav className="sidebar-nav">
            {navItems.map((item) => {
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  className={`sidebar-item ${active ? 'active' : ''}`}
                  onClick={() => { onNavigate(item.id); onClose(); }}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="sidebar-icon-wrap"><Icon name={item.icon} /></span>
                  <span className="sidebar-text">
                    <span className="sidebar-label">{item.label}</span>
                    <span className="sidebar-hint">{item.hint}</span>
                  </span>
                  <span className="sidebar-chevron" aria-hidden="true">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d="m9 6 6 6-6 6"/></svg>
                  </span>
                </button>
              );
            })}
          </nav>
        </div>

        {canInstall && onInstall && (
          <div className="sidebar-section">
            <p className="sidebar-section-label">Aplicativo</p>
            <button className="sidebar-install-card" onClick={() => { onInstall(); onClose(); }}>
              <span className="sidebar-install-icon"><Icon name="download" /></span>
              <span className="sidebar-install-text">
                <span className="sidebar-install-title">Instalar app</span>
                <span className="sidebar-install-sub">Acesso rápido na tela inicial</span>
              </span>
              <span className="sidebar-install-pill">Grátis</span>
            </button>
          </div>
        )}

        <div className="sidebar-storage">
          <div className="storage-mini-top">
            <span className="storage-mini-title"><Icon name="cloud" /> Armazenamento</span>
            <span className="storage-mini-pct" style={{ color: barColor }}>{percent.toFixed(0)}%</span>
          </div>
          <div className="storage-mini-bar" aria-hidden="true">
            <div className="storage-mini-fill" style={{ width: `${Math.max(percent, used > 0 ? 2 : 0)}%`, background: `linear-gradient(90deg, ${barColor}, #8ae7c8)` }} />
          </div>
          <div className="storage-mini-meta">
            <span>{fmtBytes(used)} de {fmtBytes(limit)}</span>
            <span>{fmtBytes(remaining)} livres</span>
          </div>
          <p className="storage-mini-note"><span className="storage-mini-note-dot" /> Nuvem ativa • {stats.totalCount} itens salvos</p>
        </div>
      </aside>
    </>
  );
}
