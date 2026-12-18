/**
 * Light, dark, or system color mode for the extension pages, plus any custom colors and the text
 * size. All live in localStorage, which every extension page shares, so they can be read before
 * the page first paints.
 */
import { browserThemeApi, forMode, themeColors, themeVars, type ThemeColors } from './theme-colors';

export type Theme = 'system' | 'light' | 'dark';
const KEY = 'theme';
const CUSTOM_COLORS_KEY = 'theme-colors';
const systemDark = matchMedia('(prefers-color-scheme: dark)');

/** The theme.css colors users can customize, grouped as the preferences page shows them. */
export const colorGroups = [
  [
    'Page',
    [
      ['--bg', 'Page background'],
      ['--surface', 'Cards and inputs'],
      ['--surface-alt', 'Panels and stats'],
      ['--border', 'Borders'],
      ['--border-strong', 'Input borders'],
    ],
  ],
  [
    'Text',
    [
      ['--text', 'Text'],
      ['--muted', 'Secondary text'],
      ['--link', 'Links'],
      ['--focus', 'Focus outline'],
    ],
  ],
  [
    'Buttons and accents',
    [
      ['--accent', 'Button'],
      ['--accent-hover', 'Button hover'],
      ['--on-accent', 'Button text'],
      ['--accent-soft', 'Secondary button hover'],
      ['--accent-line', 'Accent lines'],
    ],
  ],
  [
    'Left side bar',
    [
      ['--aside-bg', 'Left side bar background'],
      ['--aside-text', 'Left side bar text'],
      ['--aside-muted', 'Left side bar links'],
    ],
  ],
  [
    'Messages',
    [
      ['--ok-text', 'Success text'],
      ['--warn-bg', 'Warning background'],
      ['--warn-border', 'Warning border'],
      ['--warn-text', 'Warning text'],
    ],
  ],
] as const;
type Colors = Record<string, string>;

function savedColors(): Record<'light' | 'dark', Colors> {
  try {
    return { light: {}, dark: {}, ...JSON.parse(localStorage.getItem(CUSTOM_COLORS_KEY) ?? '{}') };
  } catch {
    return { light: {}, dark: {} };
  }
}

/** The mode on screen; custom colors are saved separately for light and dark. */
export function shownMode() {
  return document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
}

/** The color a variable has right now, custom or default. */
export function currentColor(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

export function saveColor(name: string, value: string) {
  const colors = savedColors();
  colors[shownMode()][name] = value;
  localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(colors));
  applyTheme();
}

/** Restores the default colors of the mode on screen. */
export function resetColors() {
  const colors = savedColors();
  colors[shownMode()] = {};
  localStorage.setItem(CUSTOM_COLORS_KEY, JSON.stringify(colors));
  applyTheme();
}

export function savedTheme(): Theme {
  const theme = localStorage.getItem(KEY);
  return theme === 'light' || theme === 'dark' ? theme : 'system';
}

export function saveTheme(theme: Theme) {
  localStorage.setItem(KEY, theme);
  applyTheme();
}

/** Follow the Firefox theme's background and text colors; always off where it can't be read. */
const MATCH_KEY = 'matchBrowserTheme';
// The last theme colors read, so pages paint in them before the theme API answers.
const COLORS_KEY = 'browserThemeColors';

export function savedMatchBrowserTheme() {
  return !!browserThemeApi() && localStorage.getItem(MATCH_KEY) === '1';
}

export function saveMatchBrowserTheme(on: boolean) {
  localStorage.setItem(MATCH_KEY, on ? '1' : '0');
  applyTheme();
}

function cachedColors(): ThemeColors | null {
  try {
    return JSON.parse(localStorage.getItem(COLORS_KEY) ?? 'null');
  } catch {
    return null;
  }
}

/** The chosen color mode always decides light or dark; theme colors are fitted to it. */
function paint(colors: ThemeColors | null) {
  const theme = savedTheme();
  const dark = theme === 'dark' || (theme === 'system' && systemDark.matches);
  const root = document.documentElement;
  root.dataset.theme = dark ? 'dark' : 'light';
  for (const name of [...root.style].filter((name) => name.startsWith('--')))
    root.style.removeProperty(name);
  // Custom colors override theme.css as inline variables on <html>.
  for (const [name, value] of Object.entries(savedColors()[shownMode()]))
    root.style.setProperty(name, value);
  // Browser theme colors, when matching, take precedence over the custom ones they cover.
  if (colors)
    for (const [name, value] of Object.entries(themeVars(forMode(colors, dark))))
      root.style.setProperty(name, value);
}

function applyTheme() {
  const matching = savedMatchBrowserTheme();
  paint(matching ? cachedColors() : null);
  if (matching)
    void browserThemeApi()!
      .getCurrent()
      .then((theme) => {
        const colors = themeColors(theme);
        localStorage.setItem(COLORS_KEY, JSON.stringify(colors));
        if (savedMatchBrowserTheme()) paint(colors);
      })
      .catch(() => {});
  // The tab strip and toolbar follow Chrome's own color scheme, not this page's, so the icons
  // use the variant that stays visible there: light hexagons on a dark browser.
  const variant = systemDark.matches ? 'icon-inverted' : 'icon';
  document.querySelector<HTMLLinkElement>('link[rel=icon]')!.href = `icons/${variant}-32.png`;
  void chrome.action
    .setIcon({ path: { 16: `icons/${variant}-16.png`, 32: `icons/${variant}-32.png` } })
    .catch(() => {});
}

/** Text size as a percentage of the browser's own text size; every page size is in rem. */
export type TextSize = '62.5' | '75' | '87.5' | '100' | '112.5' | '125' | '150';
const TEXT_SIZES: TextSize[] = ['62.5', '75', '87.5', '100', '112.5', '125', '150'];
const TEXT_SIZE_KEY = 'textSize';

export function savedTextSize(): TextSize {
  const size = localStorage.getItem(TEXT_SIZE_KEY);
  return TEXT_SIZES.find((s) => s === size) ?? '100';
}

export function saveTextSize(size: TextSize) {
  localStorage.setItem(TEXT_SIZE_KEY, size);
  applyTextSize();
}

function applyTextSize() {
  document.documentElement.style.fontSize = `${savedTextSize()}%`;
}

/** Applies the mode and text size now and whenever they change in another page or the system. */
export function watchTheme() {
  applyTheme();
  applyTextSize();
  systemDark.addEventListener('change', applyTheme);
  browserThemeApi()?.onUpdated.addListener(applyTheme);
  window.addEventListener('storage', (event) => {
    if (event.key === KEY || event.key === CUSTOM_COLORS_KEY || event.key === MATCH_KEY)
      applyTheme();
    if (event.key === TEXT_SIZE_KEY) applyTextSize();
  });
}
