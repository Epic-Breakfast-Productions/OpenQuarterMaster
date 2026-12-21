import { expect, it } from 'vitest';
import { forMode, themeColors, themeVars } from '../src/ui/theme-colors';

it('reads backgrounds and text from a Firefox theme', () => {
  expect(
    themeColors({
      colors: { frame: '#1c1b22', toolbar: 'rgb(43, 42, 51)', toolbar_text: '#fbfbfe' },
    }),
  ).toEqual({
    bg: '#1c1b22',
    surface: 'rgb(43, 42, 51)',
    text: '#fbfbfe',
    hue: '#1c1b22',
    dark: true,
  });
});

it('reads a theme like Spark: window background, sidebar cards, tab line accent', () => {
  expect(
    themeColors({
      colors: {
        frame: [248, 240, 236],
        sidebar: [255, 255, 255],
        sidebar_text: [37, 14, 11],
        tab_background_text: [37, 14, 11],
        toolbar: [255, 255, 255, 0.4],
        tab_line: [255, 149, 101],
        button_background_active: [205, 66, 8, 0.45],
      },
    }),
  ).toEqual({
    bg: 'rgb(248,240,236)',
    surface: 'rgb(255,255,255)',
    text: 'rgb(37,14,11)',
    accent: 'rgb(255,149,101)',
    hue: 'rgb(205,66,8)',
    dark: false,
  });
});

it('keeps cards on the background when the sidebar is the opposite lightness', () => {
  expect(
    themeColors({
      colors: {
        frame: '#000000',
        sidebar: [250, 250, 245],
        sidebar_text: [20, 20, 20],
        tab_background_text: '#ffffff',
      },
    }),
  ).toEqual({ bg: '#000000', surface: '#000000', text: '#ffffff', hue: '#000000', dark: true });
});

it('uses the sidebar colors when the window colors are missing', () => {
  expect(themeColors({ colors: { sidebar: [250, 250, 245], sidebar_text: [20, 20, 20] } })).toEqual(
    {
      bg: 'rgb(250,250,245)',
      surface: 'rgb(250,250,245)',
      text: 'rgb(20,20,20)',
      hue: 'rgb(250,250,245)',
      dark: false,
    },
  );
});

it('returns null when the theme has no colors, like the default theme', () => {
  expect(themeColors({ colors: null })).toBeNull();
  expect(themeColors({ colors: { frame: '#fff' } })).toBeNull();
  expect(themeColors(undefined)).toBeNull();
});

it('reads six-digit hex colors in full', () => {
  expect(themeColors({ colors: { frame: '#00ffff', toolbar_text: '#000' } })?.dark).toBe(false);
  expect(themeColors({ colors: { frame: '#fff', toolbar_text: '#000' } })?.dark).toBe(false);
});

it('leaves dark undefined for colors it cannot read', () => {
  expect(themeColors({ colors: { frame: 'teal', toolbar_text: 'white' } })?.dark).toBeUndefined();
});

it('mixes muted text and borders from the text and background', () => {
  const vars = themeVars({ bg: '#000', surface: '#111', text: '#fff' });
  expect(vars['--bg']).toBe('#000');
  expect(vars['--surface']).toBe('#111');
  expect(vars['--muted']).toBe('color-mix(in srgb, #fff 70%, #000)');
  expect(vars['--accent']).toBeUndefined();
  expect(vars['--accent-line']).toBeUndefined();
});

it('uses the theme accent for highlight lines', () => {
  const vars = themeVars({ bg: '#000', surface: '#111', text: '#fff', accent: '#f60' });
  expect(vars['--accent-line']).toBe('#f60');
  expect(vars['--aside-active']).toBe('color-mix(in srgb, #f60 30%, transparent)');
  expect(vars['--accent']).toBeUndefined();
});

it('colors buttons and links from the theme hue, readable in each mode', () => {
  const colors = { bg: '#000', surface: '#111', text: '#fff', hue: '#c03' };
  const dark = themeVars({ ...colors, dark: true });
  expect(dark['--accent']).toBe('oklch(from #c03 0.75 c h)');
  expect(dark['--on-accent']).toBe('#101115');
  expect(dark['--accent-soft']).toBe('color-mix(in srgb, oklch(from #c03 0.75 c h) 15%, #111)');
  const light = themeVars({ ...colors, dark: false });
  expect(light['--accent']).toBe('oklch(from #c03 0.48 c h)');
  expect(light['--on-accent']).toBe('#ffffff');
  expect(light['--link']).toBe('oklch(from #c03 0.45 c h)');
});

it('keeps theme colors that already match the color mode', () => {
  const light = { bg: '#fff', surface: '#fff', text: '#000', accent: '#f60', dark: false };
  expect(forMode(light, false)).toBe(light);
});

const spark = {
  bg: 'rgb(248,240,236)',
  surface: 'rgb(255,255,255)',
  text: 'rgb(37,14,11)',
  accent: 'rgb(255,149,101)',
  hue: 'rgb(205,66,8)',
  dark: false,
};

it('builds the dark version of a light theme from its hue', () => {
  expect(forMode(spark, true)).toEqual({
    bg: 'oklch(from rgb(205,66,8) 0.22 calc(c * 0.5) h)',
    surface: 'oklch(from rgb(205,66,8) 0.27 calc(c * 0.45) h)',
    text: 'oklch(from rgb(205,66,8) 0.94 0.02 h)',
    accent: 'oklch(from rgb(255,149,101) max(l, 0.7) c h)',
    hue: 'rgb(205,66,8)',
    dark: true,
  });
});

it('builds the light version of a dark theme from its hue', () => {
  const night = { bg: '#102040', surface: '#102040', text: '#fff', hue: '#2050c0', dark: true };
  expect(forMode(night, false)).toMatchObject({
    bg: 'oklch(from #2050c0 0.96 calc(c * 0.25) h)',
    text: 'oklch(from #2050c0 0.22 0.03 h)',
    dark: false,
  });
});

it('picks the most colorful shade as the hue, and gray for gray themes', () => {
  expect(
    themeColors({
      colors: { frame: '#eee', tab_background_text: '#111', icons: '#888', tab_line: '#c03' },
    })?.hue,
  ).toBe('#c03');
  expect(
    themeColors({ colors: { frame: '#eee', tab_background_text: '#111', icons: '#888' } })?.hue,
  ).toBe('#eee');
});

it("falls back to OQM's own colors without a hue", () => {
  expect(
    forMode({ bg: '#fff', surface: '#fff', text: '#000', accent: '#f60', dark: false }, true),
  ).toEqual({ bg: '#121411', surface: '#1b1e1a', text: '#ece9e3', accent: '#f60', dark: true });
});
