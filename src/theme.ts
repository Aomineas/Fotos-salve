export type ThemeId = 'dark' | 'light' | 'gold' | 'purple' | 'red' | 'pink';

export const THEMES: { id: ThemeId; label: string; color: string; color2: string; icon: string }[] = [
  { id: 'dark',   label: 'Escuro',  color: '#0f6d5c', color2: '#1ea889', icon: '🌙' },
  { id: 'light',  label: 'Claro',   color: '#2aa884', color2: '#7fdcc5', icon: '☀️' },
  { id: 'gold',   label: 'Dourado', color: '#c89b2c', color2: '#f3d57a', icon: '✨' },
  { id: 'purple', label: 'Roxo',    color: '#7c4dff', color2: '#b388ff', icon: '💜' },
  { id: 'red',    label: 'Vermelho',color: '#e05252', color2: '#ff8a80', icon: '🔥' },
  { id: 'pink',   label: 'Rosa',    color: '#e05a87', color2: '#f7a8c4', icon: '🌸' },
];

const KEY = 'fs_theme';

export function getStoredTheme(): ThemeId {
  try {
    const v = localStorage.getItem(KEY) as ThemeId | null;
    if (v && THEMES.some(t => t.id === v)) return v;
  } catch {}
  return 'dark';
}

export function applyTheme(id: ThemeId) {
  const root = document.documentElement;
  const t = THEMES.find(x => x.id === id) || THEMES[0];
  // animate transition
  root.classList.remove('theme-switching');
  // force reflow to restart animation when switching quickly
  void (root as any).offsetHeight;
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
