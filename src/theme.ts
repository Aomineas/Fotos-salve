export type ThemeId = 'dark' | 'light' | 'purple' | 'gold' | 'red' | 'rose';

export const THEMES: { id: ThemeId; name: string; desc: string; swatch: string }[] = [
  { id: 'dark', name: 'Padrão', desc: 'Azul escuro', swatch: 'linear-gradient(135deg,#1b2338,#6c8cff)' },
  { id: 'light', name: 'Claro', desc: 'Limpo e leve', swatch: 'linear-gradient(135deg,#f5f7fb,#9bb6ff)' },
  { id: 'purple', name: 'Roxo', desc: 'Violeta neon', swatch: 'linear-gradient(135deg,#2a1842,#b06cff)' },
  { id: 'gold', name: 'Dourado', desc: 'Premium gold', swatch: 'linear-gradient(135deg,#3a2a12,#f0c35a)' },
  { id: 'red', name: 'Vermelho', desc: 'Energia bold', swatch: 'linear-gradient(135deg,#3a1618,#ff6a6a)' },
  { id: 'rose', name: 'Rosa', desc: 'Suave moderno', swatch: 'linear-gradient(135deg,#3a182a,#ff7fba)' },
];

const KEY = 'fotos-salve-theme';

export function getStoredTheme(): ThemeId {
  try {
    const v = localStorage.getItem(KEY) as ThemeId | null;
    if (v && THEMES.some(t => t.id === v)) return v;
  } catch {}
  return 'dark';
}

export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  if (id === 'dark') root.removeAttribute('data-theme');
  else root.setAttribute('data-theme', id);
  try { localStorage.setItem(KEY, id); } catch {}
  // update meta theme-color for mobile chrome
  const meta = document.querySelector('meta[name="theme-color"]');
  const colors: Record<ThemeId, string> = { dark:'#0d111a', light:'#f5f7fb', purple:'#100c18', gold:'#12100b', red:'#140d0d', rose:'#160e14' };
  if (meta) meta.setAttribute('content', colors[id] || colors.dark);
}
