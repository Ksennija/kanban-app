import { describe, expect, it } from '@jest/globals';
import { THEME_STORAGE_KEY, otherTheme, resolveTheme } from './theme';

describe('resolveTheme', () => {
  it('uses a saved dark choice, whatever the device prefers', () => {
    expect(resolveTheme('dark', false)).toBe('dark');
    expect(resolveTheme('dark', true)).toBe('dark');
  });

  it('uses a saved light choice, whatever the device prefers', () => {
    expect(resolveTheme('light', true)).toBe('light');
    expect(resolveTheme('light', false)).toBe('light');
  });

  it('follows the device when nothing is saved', () => {
    expect(resolveTheme(null, true)).toBe('dark');
    expect(resolveTheme(null, false)).toBe('light');
  });

  it.each(['', 'Dark', 'DARK', 'blue', 'system', ' dark'])(
    'ignores the saved value %p and follows the device',
    (saved) => {
      expect(resolveTheme(saved, true)).toBe('dark');
      expect(resolveTheme(saved, false)).toBe('light');
    }
  );
});

describe('otherTheme', () => {
  it('swaps light and dark', () => {
    expect(otherTheme('light')).toBe('dark');
    expect(otherTheme('dark')).toBe('light');
  });
});

describe('THEME_STORAGE_KEY', () => {
  it('is the key the inline script in index.html reads', () => {
    expect(THEME_STORAGE_KEY).toBe('kanban-theme');
  });
});
