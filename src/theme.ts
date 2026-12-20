export type ThemeId = 'dark' | 'light' | 'gold' | 'purple' | 'red' | 'pink';

export interface ThemeDef {
  id: ThemeId;
  name: string;
  label: string;
  color: string;
  color2: string;
  swatch: string;
  icon: string;
}

export const THEMES: ThemeDef[] = [
  { id: 'dark',   name: 'Escuro',   label: 'Escuro',   color: '#0f6d5c', color2: '#1ea889', swatch: 'linear-gradient(135deg,#0f6d5c,#1ea889)', icon: 'moon' },
  { id: 'light',  name: 'Claro',    label: 'Claro',    color: '#2aa884', color2: '#7fdcc5', swatch: 'linear-gradient(135deg,#e9fbf6,#7fdcc5)', icon: 'sun' },
  { id: 'gold',   name: 'Dourado',  label: 'Dourado',  color: '#c89b2c', color2: '#f3d57a', swatch: 'linear-gradient(135deg,#b8871f,#f3d57a)', icon: 'star' },
  { id: 'purple', name: 'Roxo',     label: 'Roxo',     color: '#7c4dff', color2: '#b388ff', swatch: 'linear-gradient(135deg,#6a3df0,#c3a6ff)', icon: 'gem' },
  { id: 'red',    name: 'Vermelho', label: 'Vermelho', color: '#e05252', color2: '#ff8a80', swatch: 'linear-gradient(135deg,#d84545,#ff9a90)', icon: 'fire' },
  { id: 'pink',   name: 'Rosa',     label: 'Rosa',     color: '#e05a87', color2: '#f7a8c4', swatch: 'linear-gradient(135deg,#de5f8a,#f7b7cc)', icon: 'heart' },
];

const KEY = 'fs_theme';

export function getStoredTheme(): ThemeId {
  try {
    const v = localStorage.getItem(KEY) as ThemeId | null;
    if (v && THEMES.some((t) => t.id === v)) return v;
  } catch {}
  return 'dark';
}

export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  root.classList.add('theme-switching');
  root.setAttribute('data-theme', id);
  root.style.setProperty('--theme-accent', t.color);
  root.style.setProperty('--theme-accent-2', t.color2);
  try { localStorage.setItem(KEY, id); } catch {}
  const meta = document.querySelector('meta[name="theme-color"]');
  const colors: Record<ThemeId, string> = {
    dark: '#0a1412', light: '#eef7f4', gold: '#14120a', purple: '#120d1c', red: '#160c0c', pink: '#160d12',
  };
  if (meta) meta.setAttribute('content', colors[id] || colors.dark);
  window.setTimeout(() => root.classList.remove('theme-switching'), 700);
}
