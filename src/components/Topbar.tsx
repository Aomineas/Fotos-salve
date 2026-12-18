import { useState } from 'react';
import type { User, View } from '../types';

interface Props {
  user: User;
  view: View;
  search: string;
  onSearch: (v: string) => void;
  onNavigate: (v: View) => void;
  onOpenUpload: () => void;
  onLogout: () => void;
  canInstall?: boolean;
  onInstall?: () => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function Topbar({ user, search, onSearch, onNavigate, onOpenUpload, onLogout, canInstall, onInstall, onRefresh, refreshing }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="brand" onClick={() => onNavigate('home')} aria-label="Ir para Início">
          <img className="brand-logo" src="/favicon.svg" alt="" />
          <div className="brand-wordmark">
            <span className="brand-name">Fotos <span>Salve</span></span>
            <small>sua nuvem pessoal</small>
          </div>
        </button>
      </div>

      <div className={`topbar-center ${mobileSearchOpen ? 'mobile-open' : ''}`}>
        <div className="search-bar">
          <span className="search-bar-icon">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
            </svg>
          </span>
          <input
            type="search"
            placeholder="Pesquisar suas fotos e vídeos..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            aria-label="Pesquisar"
          />
          {search && <button className="search-clear" onClick={() => onSearch('')} aria-label="Limpar busca">✕</button>}
          <button className="search-submit" aria-label="Buscar">Buscar</button>
        </div>
      </div>

      <div className="topbar-right">
        <button className="icon-btn mobile-search-toggle" onClick={() => setMobileSearchOpen(v => !v)} aria-label="Pesquisar">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
          </svg>
        </button>

        <button className="btn-primary topbar-upload" onClick={onOpenUpload} title="Enviar fotos ou vídeos">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M12 16V4m0 0 4 4m-4-4-4 4"/><path d="M4 20h16"/>
          </svg>
          <span>Enviar</span>
        </button>

        <button className={`icon-btn topbar-icon-btn ${refreshing ? 'spinning' : ''}`} onClick={onRefresh} title="Atualizar fotos enviadas" aria-label="Atualizar" disabled={!!refreshing}>
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
        </button>

        <button className="icon-btn topbar-icon-btn" onClick={() => onNavigate('settings')} title="Configurações" aria-label="Configurações">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/>
            <path d="M19 12a7 7 0 0 0-.1-1l2.1-1.6-1.8-3.1-2.5 1a7 7 0 0 0-1.7-1l-.4-2.7h-3.6l-.4 2.7a7 7 0 0 0-1.7 1l-2.5-1-1.8 3.1L5.1 11a7 7 0 0 0 0 2l-2.1 1.6 1.8 3.1 2.5-1c.5.4 1.1.8 1.7 1l.4 2.7h3.6l.4-2.7c.6-.2 1.2-.6 1.7-1l2.5 1 1.8-3.1L18.9 13c.1-.3.1-.7.1-1Z"/>
          </svg>
        </button>

        <div className="profile-wrap avatar-wrap">
          <button className="avatar-btn" onClick={() => setMenuOpen(v => !v)} aria-label="Menu da conta" title={user.name}>
            <span className="avatar">{initial}</span>
          </button>
          {menuOpen && (
            <>
              <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
              <div className="profile-menu account-menu" role="menu">
                <div className="profile-menu-header account-menu-head">
                  <div className="avatar lg">{initial}</div>
                  <div className="account-menu-ident">
                    <strong className="profile-menu-name">{user.name}</strong>
                    <span className="profile-menu-email">{user.email}</span>
                  </div>
                </div>
                <div className="account-menu-status">
                  <span className="status-pill ok">Nuvem ativa</span>
                </div>
                <div className="menu-divider" />
                {canInstall && onInstall && (
                  <button className="menu-item" role="menuitem" onClick={() => { onInstall(); setMenuOpen(false); }}>
                    <span className="menu-item-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 19h14"/></svg></span>
                    <span>Instalar app</span>
                  </button>
                )}
                <button className="menu-item" role="menuitem" onClick={() => { onNavigate('settings'); setMenuOpen(false); }}>
                  <span className="menu-item-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4Z"/><path d="M19 12a7 7 0 0 0-.1-1l2.1-1.6-1.8-3.1-2.5 1a7 7 0 0 0-1.7-1l-.4-2.7h-3.6l-.4 2.7a7 7 0 0 0-1.7 1l-2.5-1-1.8 3.1L5.1 11a7 7 0 0 0 0 2l-2.1 1.6 1.8 3.1 2.5-1c.5.4 1.1.8 1.7 1l.4 2.7h3.6l.4-2.7c.6-.2 1.2-.6 1.7-1l2.5 1 1.8-3.1L18.9 13c.1-.3.1-.7.1-1Z"/></svg></span>
                  <span>Configurações</span>
                </button>
                <button className="menu-item" role="menuitem" onClick={() => { onNavigate('library'); setMenuOpen(false); }}>
                  <span className="menu-item-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v14H6.5A2.5 2.5 0 0 1 4 15.5z"/><path d="M4 6.5v9A2.5 2.5 0 0 1 6.5 13H20"/></svg></span>
                  <span>Minha biblioteca</span>
                </button>
                <div className="menu-divider" />
                <button className="menu-item danger" role="menuitem" onClick={() => { setMenuOpen(false); onLogout(); }}>
                  <span className="menu-item-icon"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg></span>
                  <span>Sair da conta</span>
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
