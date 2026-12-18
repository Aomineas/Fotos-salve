import type { View } from '../types';

interface Props {
  view: View;
  onNavigate: (v: View) => void;
  onOpenUpload: () => void;
}

const items: { id: View; label: string; icon: string }[] = [
  { id: 'home', label: 'Início', icon: 'home' },
  { id: 'photos', label: 'Fotos', icon: 'photo' },
  { id: 'videos', label: 'Vídeos', icon: 'video' },
  { id: 'library', label: 'Biblioteca', icon: 'library' },
  { id: 'device', label: 'Celular', icon: 'device' },
];

function Icon({ name, active }: { name: string; active?: boolean }) {
  const c = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: active ? 2 : 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'home': return <svg {...c}><path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.8V21h14V9.8"/></svg>;
    case 'photo': return <svg {...c}><rect x="3" y="5" width="18" height="14" rx="2"/><circle cx="8.5" cy="9.5" r="1.2" fill="currentColor" stroke="none"/><path d="M21 16l-5.2-5.2L5 21"/></svg>;
    case 'video': return <svg {...c}><rect x="2.5" y="6" width="13" height="12" rx="2.2"/><path d="m15.5 10 6-3.5v11l-6-3.5z"/></svg>;
    case 'library': return <svg {...c}><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4H20v16H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 17.5A2.5 2.5 0 0 1 6.5 15H20"/></svg>;
    case 'device': return <svg {...c}><rect x="7" y="3" width="10" height="18" rx="2.4"/><path d="M10 17h4"/></svg>;
    case 'upload': return <svg {...c}><path d="M12 16V4"/><path d="m7 8 5-5 5 5"/><path d="M4 20h16"/></svg>;
    default: return null;
  }
}

export function BottomNav({ view, onNavigate, onOpenUpload }: Props) {
  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      {items.slice(0, 2).map((it) => {
        const active = view === it.id;
        return (
          <button key={it.id} className={`bottom-nav-item ${active ? 'active' : ''}`} onClick={() => onNavigate(it.id)} aria-current={active ? 'page' : undefined}>
            <span className="bottom-nav-icon"><Icon name={it.icon} active={active} /></span>
            <span className="bottom-nav-label">{it.label}</span>
          </button>
        );
      })}
      <button className="bottom-nav-upload" onClick={onOpenUpload} aria-label="Enviar mídia">
        <span className="bottom-nav-upload-inner"><Icon name="upload" /></span>
      </button>
      {items.slice(2).map((it) => {
        const active = view === it.id;
        return (
          <button key={it.id} className={`bottom-nav-item ${active ? 'active' : ''}`} onClick={() => onNavigate(it.id)} aria-current={active ? 'page' : undefined}>
            <span className="bottom-nav-icon"><Icon name={it.icon} active={active} /></span>
            <span className="bottom-nav-label">{it.label}</span>
          </button>
        );
      })}
    </nav>
  );
}
