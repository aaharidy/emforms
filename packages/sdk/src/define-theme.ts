/**
 * defineTheme
 */

/**
 * Internal Dependencies
 */
import type { ThemeDef } from './types/theme';

/** Declares a theme. Register it through `defineAddon({ themes: [...] })`. */
export function defineTheme<T extends ThemeDef>(def: T): T {
  return def;
}
