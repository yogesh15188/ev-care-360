import { create } from 'zustand';

type Theme = 'light' | 'dark';

function initialTheme(): Theme {
  if (typeof document !== 'undefined' && document.documentElement.classList.contains('dark')) return 'dark';
  return 'light';
}

let themeTimer: number | null = null;

interface ThemeState {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: () => void;
}

export const useTheme = create<ThemeState>((set, get) => ({
  theme: initialTheme(),
  setTheme: (theme) => {
    const root = document.documentElement;
    // Cross-fade colours for ~220ms while the theme flips (skipped for reduced motion).
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (!reduce) {
      root.classList.add('theme-anim');
      if (themeTimer) window.clearTimeout(themeTimer);
      themeTimer = window.setTimeout(() => {
        root.classList.remove('theme-anim');
        themeTimer = null;
      }, 260);
    }
    root.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem('evcare-theme', theme);
    } catch {
      /* ignore */
    }
    set({ theme });
  },
  toggle: () => get().setTheme(get().theme === 'dark' ? 'light' : 'dark'),
}));
