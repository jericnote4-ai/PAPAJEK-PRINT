import { UiThemeId } from '../types/rushId';

export interface StudioThemeOption {
  id: UiThemeId;
  name: string;
  tagline: string;
  isDark: boolean;
  primarySwatch: string;
  accentSwatch: string;
}

export const DEFAULT_UI_THEME: UiThemeId = 'cyber-cyan';

export const STUDIO_THEMES: StudioThemeOption[] = [
  {
    id: 'cyber-cyan',
    name: 'Cyber Cyan',
    tagline: 'Deep obsidian & electric cyan',
    isDark: true,
    primarySwatch: '#020917',
    accentSwatch: '#22d3ee',
  },
  {
    id: 'royal-cobalt',
    name: 'Royal Cobalt',
    tagline: 'Midnight navy & cobalt glow',
    isDark: true,
    primarySwatch: '#03081c',
    accentSwatch: '#3b82f6',
  },
  {
    id: 'emerald-neon',
    name: 'Emerald Studio',
    tagline: 'Dark teal & neon mint',
    isDark: true,
    primarySwatch: '#02120f',
    accentSwatch: '#10b981',
  },
  {
    id: 'crimson-pro',
    name: 'Crimson Pro',
    tagline: 'Graphite obsidian & crimson red',
    isDark: true,
    primarySwatch: '#12040a',
    accentSwatch: '#f43f5e',
  },
  {
    id: 'clean-light',
    name: 'Clean Light',
    tagline: 'Daylight white & studio blue',
    isDark: false,
    primarySwatch: '#f1f5f9',
    accentSwatch: '#2563eb',
  },
];

export function resolveUiTheme(raw?: unknown): UiThemeId {
  if (
    raw === 'cyber-cyan' ||
    raw === 'royal-cobalt' ||
    raw === 'emerald-neon' ||
    raw === 'crimson-pro' ||
    raw === 'clean-light'
  ) {
    return raw;
  }
  return DEFAULT_UI_THEME;
}
