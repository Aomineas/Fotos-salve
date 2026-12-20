import { useState } from 'react';
import type { User, View } from '../types';

interface Props {
  user: User;
  view: View;
  search: string;
  onSearch: (v: string) => void;
  onNavigate: (v: View) => void;
  onRefresh?: () => void;
  refreshing?: boolean;
}

export function Topbar({ user, search, onSearch, onNavigate, onRefresh, refreshing, view }: Props) {
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const initial = (user?.name || user?.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <header className="topbar topbar-gf">
      <div className="topbar-left">
        <button className="brand brand-gf" onClick={() => onNavigate('photos')} aria-label="Ir para Fotos">
          <span className="brand-mark">
            <img className="brand-logo" src="/favicon.svg" alt="" />
          </span>
          <span className="brand-name brand-name-glow">Fotos <span className="brand-name-rest">Salve</span></span>
        </button>
      </div>

      <div className={`topbar-center ${mobileSearchOpen ? 'mobile-open' : ''}`}>
        <div className="search-bar search-bar-gf">
          <span className="search-bar-icon">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
            </svg>
          </span>
          <input
            type="search"
            placeholder="Pesquise suas fotos e vídeos"
            value={search}
            onChange={(e) => onSearch(e.target.value)}
            onFocus={() => { if (view !== 'photos') onNavigate('photos'); }}
            aria-label="Pesquisar"
          />
          {search && <button className="search-clear" onClick={() => onSearch('')} aria-label="Limpar busca">×</button>}
        </div>
      </div>

      <div className="topbar-right">
        <button className="icon-btn mobile-search-toggle" onClick={() => setMobileSearchOpen(v => !v)} aria-label="Pesquisar">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
            <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
          </svg>
        </button>

        <button className={`icon-btn topbar-icon-btn ${refreshing ? 'spinning' : ''}`} onClick={onRefresh} title="Atualizar" aria-label="Atualizar" disabled={!!refreshing}>
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12a9 9 0 1 1-2.64-6.36"/>
            <polyline points="21 3 21 9 15 9"/>
          </svg>
        </button>

        <button className={`topbar-profile-btn gf-avatar ${view === 'settings' ? 'active' : ''}`} onClick={() => onNavigate('settings')} aria-label="Abrir perfil" title={user?.name || 'Perfil'}>
          <span className="topbar-profile-ring">
            {user?.picture ? <img src={user.picture} alt="" className="topbar-profile-avatar" /> : <span className="topbar-profile-fallback">{initial}</span>}
          </span>
        </button>
      </div>
    </header>
  );
}
