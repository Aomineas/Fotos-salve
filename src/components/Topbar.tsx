import { useState } from 'react';
import type { User, View } from '../types';

interface Props {
  user: User;
  view: View;
  search: string;
  onSearch: (v: string) => void;
  onToggleSidebar: () => void;
  onNavigate: (v: View) => void;
  onOpenUpload: () => void;
  onLogout: () => void;
  canInstall?: boolean;
  onInstall?: () => void;
}

export function Topbar({ user, search, onSearch, onToggleSidebar, onNavigate, onOpenUpload, onLogout, canInstall, onInstall }: Props) {
  const [menuOpen, setMenuOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase();

  return (
    <header className="topbar">
      <div className="topbar-left">
        <button className="hamburger" onClick={onToggleSidebar} aria-label="Abrir/fechar menu" title="Menu">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
            <path d="M4 7h16M4 12h16M4 17h16"/>
          </svg>
        </button>
        <button className="brand" onClick={() => onNavigate('home')} aria-label="Ir para o início">
          <span className="brand-icon">
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none">
              <defs>
                <linearGradient id="lgTop" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#7aa2ff"/>
                  <stop offset="100%" stopColor="#4f7cff"/>
                </linearGradient>
              </defs>
              <path d="M12 2l1.8 4.7L18.5 8.5l-4.7 1.8L12 15l-1.8-4.7L5.5 8.5l4.7-1.8L12 2Z" fill="url(#lgTop)"/>
              <path d="M18.2 13l.9 2.4 2.4.9-2.4.9-.9 2.4-.9-2.4-2.4-.9 2.4-.9.9-2.4Z" fill="#9dbeff" opacity=".9"/>
            </svg>
          </span>
          <span className="brand-wordmark">
            <span className="brand-name">Fotos Salve</span>
            <small>Suas memórias na nuvem</small>
          </span>
        </button>
      </div>

      <div className={`topbar-center ${mobileSearchOpen ? 'mobile-open' : ''}`}>
        <div className="search-bar">
          <span className="search-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
          </span>
          <input
            className="search-input"
            placeholder="Pesquisar suas fotos e vídeos..."
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
          {search && (
            <button className="icon-btn ghost search-clear" onClick={() => onSearch('')} aria-label="Limpar busca">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18"/></svg>
            </button>
          )}
        </div>
      </div>

      <div className="topbar-right">
        <button className="icon-btn mobile-search-btn" onClick={() => setMobileSearchOpen(v => !v)} aria-label="Pesquisar">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/></svg>
        </button>

        {canInstall && onInstall && (
          <button className="btn-install-cta" onClick={onInstall} title="Instalar aplicativo" aria-label="Instalar app">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 3v12"/><path d="m7 11 5 5 5-5"/><path d="M5 19h14"/></svg>
            <span>Instalar</span>
          </button>
        )}

        <button className="btn-upload-cta" onClick={onOpenUpload} title="Enviar arquivos">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M12 16V4m0 0 4 4m-4-4-4 4"/><path d="M4 20h16"/></svg>
          <span>Criar</span>
        </button>

        <div className="avatar-wrap">
          <button className="avatar" onClick={() => setMenuOpen(v => !v)} aria-label="Menu da conta" title={user.name}>
            {initial}
          </button>
          {menuOpen && (
            <>
              <div className="menu-backdrop" onClick={() => setMenuOpen(false)} />
              <div className="account-menu" role="menu">
                <div className="account-menu-head">
                  <div className="avatar lg">{initial}</div>
                  <div className="account-menu-ident">
                    <strong>{user.name}</strong>
                    <span>{user.email}</span>
                  </div>
                </div>
                <div className="account-menu-status">
                  <span className="status-pill ok">Nuvem ativa</span>
                </div>
                <div className="menu-divider" />
                {canInstall && onInstall && (
                  <button className="menu-item" role="menuitem" onClick={() => { onInstall(); setMenuOpen(false); }}>
                    <span className="menu-item-icon">⬇</span>
                    <span>Instalar app</span>
                  </button>
                )}
                <button className="menu-item" role="menuitem" onClick={() => { onNavigate('settings'); setMenuOpen(false); }}>
                  <span className="menu-item-icon">⚙</span>
                  <span>Configurações</span>
                </button>
                <button className="menu-item" role="menuitem" onClick={() => { onNavigate('library'); setMenuOpen(false); }}>
                  <span className="menu-item-icon">▣</span>
                  <span>Minha biblioteca</span>
                </button>
                <div className="menu-divider" />
                <button className="menu-item danger" role="menuitem" onClick={() => { setMenuOpen(false); onLogout(); }}>
                  <span className="menu-item-icon">↪</span>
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
