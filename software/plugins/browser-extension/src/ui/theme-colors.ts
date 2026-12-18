/**
 * Turns a Firefox browser theme into extension colors. Only Firefox lets extensions read the
 * current theme (no permission needed); Chrome and Edge have no such API, so the option is hidden.
 */
type ThemeColor = string | number[] | null | undefined;
export type BrowserTheme = { colors?: Record<string, ThemeColor> | null };
type ThemeApi = {
  getCurrent(): Promise<BrowserTheme>;
  onUpdated: { addListener(listener: () => void): void };
};
/** Backgrounds, text and highlight lines; buttons and links keep the OQM accent colors. */
export type ThemeColors = {
  bg: string;
  surface: string;
  text: string;
  accent?: string;
  /** The color the theme's other color mode is built from. */
  hue?: string;
  dark?: boolean;
};

export function browserThemeApi() {
  return (globalThis as { browser?: { theme?: ThemeApi } }).browser?.theme;
}

function css(color: ThemeColor) {
  if (Array.isArray(color)) return `rgb(${color.slice(0, 3).join(',')})`;
  return color || undefined;
}

/** The red, green and blue of a hex or rgb() color; undefined for others, such as names. */
function rgbOf(color: string) {
  let rgb: number[] | undefined;
  const hex = /^#([0-9a-f]{6}|[0-9a-f]{3})/i.exec(color)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join('') : hex;
    rgb = [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
  } else {
    rgb = /^rgba?\(([^)]*)\)/i
      .exec(color)?.[1]
      .split(/[\s,/]+/)
      .slice(0, 3)
      .map(Number);
  }
  return !rgb || rgb.length < 3 || rgb.some(Number.isNaN) ? undefined : rgb;
}

/** Whether a color is dark; undefined for colors it can't read. */
function isDark(color: string) {
  const rgb = rgbOf(color);
  if (!rgb) return undefined;
  const [r, g, b] = rgb;
  return 0.299 * r + 0.587 * g + 0.114 * b < 128;
}

/** How far a color is from gray; -1 for colors it can't read. */
function saturation(color: string) {
  const rgb = rgbOf(color);
  return rgb ? Math.max(...rgb) - Math.min(...rgb) : -1;
}

/** Null when the theme sets no background or text color, like Firefox's default theme. */
export function themeColors(theme: BrowserTheme | undefined): ThemeColors | null {
  const c = theme?.colors ?? {};
  // The window color shows the theme best; each background keeps the text color made for it.
  const frame = css(c.frame);
  const frameText = css(c.tab_background_text) ?? css(c.toolbar_text);
  const [bg, text] =
    frame && frameText
      ? [frame, frameText]
      : [css(c.sidebar), css(c.sidebar_text) ?? css(c.popup_text)];
  if (!bg || !text) return null;
  const dark = isDark(bg);
  // Cards take a lighter theme color only when it is as light or dark as the background,
  // so the same text color still reads on them.
  const surface =
    [css(c.sidebar), css(c.popup), css(c.toolbar)].find(
      (color) => color && isDark(color) === dark,
    ) ?? bg;
  const accent = css(c.tab_line) ?? css(c.icons_attention);
  // The theme's most colorful shade, which its other color mode is built from.
  const hue = [
    frame,
    css(c.button_background_active),
    css(c.tab_line),
    css(c.icons_attention),
    css(c.popup_highlight),
    css(c.icons),
  ]
    .filter((color) => color !== undefined)
    .reduce((best, color) => (saturation(color) > saturation(best) ? color : best), bg);
  return { bg, surface, text, ...(accent && { accent }), hue, dark };
}

/** OQM's own backgrounds and text for each color mode, as in theme.css. */
const BASE = {
  light: { bg: '#f7f6f1', surface: '#ffffff', text: '#1a1d19' },
  dark: { bg: '#121411', surface: '#1b1e1a', text: '#ece9e3' },
};

/**
 * Fits theme colors to the color mode. Firefox reports only a theme's light colors, even while
 * it shows the theme's dark version, so when the mode is the other way round the other version
 * is built from the theme's hue: the same color at that mode's lightness. Gray themes stay gray.
 */
export function forMode(colors: ThemeColors, dark: boolean): ThemeColors {
  if (colors.dark === dark) return colors;
  const { hue, accent } = colors;
  if (!hue) return { ...(dark ? BASE.dark : BASE.light), ...(accent && { accent }), dark };
  const shade = (lightness: number, chroma: string) =>
    `oklch(from ${hue} ${lightness} ${chroma} h)`;
  if (dark)
    return {
      bg: shade(0.22, 'calc(c * 0.5)'),
      surface: shade(0.27, 'calc(c * 0.45)'),
      text: shade(0.94, '0.02'),
      // Highlights are lightened so they still show on the dark background.
      ...(accent && { accent: `oklch(from ${accent} max(l, 0.7) c h)` }),
      hue,
      dark,
    };
  return {
    bg: shade(0.96, 'calc(c * 0.25)'),
    surface: shade(0.99, 'calc(c * 0.1)'),
    text: shade(0.22, '0.03'),
    ...(accent && { accent }),
    hue,
    dark,
  };
}

/** CSS variable overrides for theme.css; muted text and borders are mixed from text and background. */
export function themeVars({
  bg,
  surface,
  text,
  accent,
  hue,
  dark,
}: ThemeColors): Record<string, string> {
  const mix = (percent: number) => `color-mix(in srgb, ${text} ${percent}%, ${bg})`;
  const accentVars: Record<string, string> = accent
    ? {
        '--accent-line': accent,
        '--aside-active': `color-mix(in srgb, ${accent} 30%, transparent)`,
        '--aside-hover': `color-mix(in srgb, ${accent} 15%, transparent)`,
      }
    : {};
  // Buttons and links take the theme's hue at a fixed lightness for each mode, so their text
  // stays readable whatever the theme.
  const shade = (lightness: number) => `oklch(from ${hue} ${lightness} c h)`;
  const hueVars: Record<string, string> =
    hue && dark !== undefined
      ? {
          '--accent': shade(dark ? 0.75 : 0.48),
          '--accent-hover': shade(dark ? 0.82 : 0.4),
          '--on-accent': dark ? '#101115' : '#ffffff',
          '--accent-soft': `color-mix(in srgb, ${shade(dark ? 0.75 : 0.48)} 15%, ${surface})`,
          '--link': shade(dark ? 0.82 : 0.45),
          '--ok-text': shade(dark ? 0.82 : 0.4),
        }
      : {};
  return {
    ...accentVars,
    ...hueVars,
    '--bg': bg,
    '--surface': surface,
    '--surface-alt': `color-mix(in srgb, ${text} 6%, ${surface})`,
    '--border': mix(18),
    '--border-strong': mix(30),
    '--text': text,
    '--muted': mix(70),
    // The main page's side menu is set apart from the page by a little of the text color.
    '--aside-bg': mix(5),
    '--aside-text': text,
    '--aside-muted': mix(70),
  };
}
