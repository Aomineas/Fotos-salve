import type { View } from '../types';

interface Props {
  view: View;
  onNavigate: (v: View) => void;
  onOpenUpload: () => void;
  onCreateAlbum: () => void;
}

const items: { id: View; label: string; icon: 'photos' | 'collections' | 'settings' }[] = [
  { id: 'photos', label: 'Fotos', icon: 'photos' },
  { id: 'collections', label: 'Coleções', icon: 'collections' },
];

function Icon({ name, active }: { name: string; active?: boolean }) {
  const p = { width: 24, height: 24, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: active ? 2.1 : 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  switch (name) {
    case 'photos':
      return active
        ? <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M13.2 3.4a2 2 0 0 0-2.4 0L3.9 8.7A2 2 0 0 0 3 10.4V19a2 2 0 0 0 2 2h4.5v-5.2a2.5 2.5 0 0 1 5 0V21H19a2 2 0 0 0 2-2v-8.6a2 2 0 0 0-.9-1.7l-6.9-5.3Z"/></svg>
        : <svg {...p}><path d="M3 10.5 12 3l9 7.5"/><path d="M5.5 9.8V21h13V9.8"/></svg>;
    case 'collections':
      return active
        ? <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h9A2.5 2.5 0 0 1 18 6.5V16a2 2 0 0 1-2 2H6.5A2.5 2.5 0 0 1 4 15.5v-9Z"/><path d="M8 8h12v11.5A2.5 2.5 0 0 1 17.5 22H8V8Z" opacity=".55"/></svg>
        : <svg {...p}><rect x="3.5" y="4" width="13" height="13" rx="2.5"/><path d="M7.5 8h11v10.5A2.5 2.5 0 0 1 16 21H7.5V8Z"/></svg>;
    case 'settings':
      return active
        ? <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><path d="M12 12.8a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6Zm0 1.7c-3 0-5.5 1.7-6.3 4.2-.2.7.3 1.3 1 1.3h10.6c.7 0 1.2-.6 1-1.3-.8-2.5-3.3-4.2-6.3-4.2Z"/></svg>
        : <svg {...p}><path d="M12 12a3.25 3.25 0 1 0 0-6.5 3.25 3.25 0 0 0 0 6.5Z"/><path d="M5.5 19.2c.7-2.6 3.2-4.2 6.5-4.2s5.8 1.6 6.5 4.2"/></svg>;
    case 'album':
      return <svg {...p}><path d="M3 7.5A2.5 2.5 0 0 1 5.5 5H10l2 2h6.5A2.5 2.5 0 0 1 21 9.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 17.5v-10Z"/><path d="M12 11v5M9.5 13.5h5"/></svg>;
    case 'upload':
      return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M12 5v14M5 12h14"/></svg>;
    default: return null;
  }
}

export function BottomNav({ view, onNavigate, onOpenUpload, onCreateAlbum }: Props) {
  const nav = (id: View, label: string, icon: string) => {
    const active = view === id;
    return (
      <button key={id} className={`bn-item ${active ? 'active' : ''}`} onClick={() => onNavigate(id)} aria-current={active ? 'page' : undefined} aria-label={label}>
        <span className="bn-pill"><Icon name={icon} active={active} /></span>
        <span className="bn-label">{label}</span>
      </button>
    );
  };

  return (
    <nav className="bottom-nav" aria-label="Navegação principal">
      {nav('photos', 'Fotos', 'photos')}
      {nav('collections', 'Coleções', 'collections')}
      <button className="bn-upload" onClick={onOpenUpload} aria-label="Enviar mídia">
        <span className="bn-upload-inner"><Icon name="upload" /></span>
        <span className="bn-label">Enviar</span>
      </button>
      <button className="bn-item" onClick={onCreateAlbum} aria-label="Criar álbum">
        <span className="bn-pill"><Icon name="album" /></span>
        <span className="bn-label">Álbum</span>
      </button>
      {nav('settings', 'Perfil', 'settings')}
    </nav>
  );
}
