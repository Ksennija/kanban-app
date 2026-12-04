export type Theme = 'light' | 'dark';

// Where the user's choice is saved. The inline script in index.html reads the same key.
export const THEME_STORAGE_KEY = 'kanban-theme';

// The theme to show: a saved choice wins, anything else (nothing saved, or a value that is not
// "light" or "dark") follows the device.
export function resolveTheme(saved: string | null, prefersDark: boolean): Theme {
  if (saved === 'light' || saved === 'dark') return saved;
  return prefersDark ? 'dark' : 'light';
}

export function otherTheme(theme: Theme): Theme {
  return theme === 'dark' ? 'light' : 'dark';
}
