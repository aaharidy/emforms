/**
 * Core Themes
 *
 * The 3 Free themes shipped by `@emforms/render` (base, paper, contrast), declared with `defineTheme()`.
 * Token values mirror the theme CSS, so builder swatches and checks match what visitors see.
 */

/**
 * Internal Dependencies
 */
import { DEFAULT_THEME_ID } from '@emforms/schema';
import { defineTheme, type ThemeDef } from '@emforms/sdk';

/** Base theme (`themes/base.css`); always loaded, the other themes build on it. */
const base = defineTheme({
  id: DEFAULT_THEME_ID,
  label: 'Base',
  tokens: {
    accent: '#2f5ef0',
    bg: 'transparent',
    text: '#18181b',
    muted: '#5f5f66',
    radius: '8px',
    font: 'inherit',
    fieldBg: '#ffffff',
    error: '#b42318',
  },
  css: '@emforms/render/themes/base.css',
  darkMode: true,
});

/** Paper theme (`themes/paper.css`): warm paper, serif text, small radius. */
const paper = defineTheme({
  id: 'core/paper',
  label: 'Paper',
  tokens: {
    accent: '#1f6f5c',
    bg: '#fbfaf7',
    text: '#22201c',
    muted: '#5e584f',
    radius: '4px',
    font: 'Georgia, "Iowan Old Style", "Times New Roman", serif',
    fieldBg: '#ffffff',
    error: '#b42318',
  },
  css: '@emforms/render/themes/paper.css',
  darkMode: true,
});

/** Contrast theme (`themes/contrast.css`): black on white, square corners, heavy lines. */
const contrast = defineTheme({
  id: 'core/contrast',
  label: 'Contrast',
  tokens: {
    accent: '#000000',
    bg: '#ffffff',
    text: '#000000',
    muted: '#333333',
    radius: '0',
    font: 'inherit',
    fieldBg: '#ffffff',
    error: '#a50e0e',
  },
  css: '@emforms/render/themes/contrast.css',
  darkMode: true,
});

/** The 3 Free themes, base first. */
export const CORE_THEMES: readonly ThemeDef[] = [base, paper, contrast];
