/**
 * Route Error Mapper
 *
 * The one place a `DomainError` becomes a `PluginRouteError`. Unknown errors → `INTERNAL` 500, no stack, no answers.
 */

/**
 * EmDash / Astro Dependencies
 */
import { PluginRouteError } from 'emdash';

/**
 * Internal Dependencies
 */
import { isAddonError } from '@emforms/sdk';
import { DomainError } from '@/engine/errors';

/** Maps any thrown value to a route error. */
export function toRouteError(error: unknown): PluginRouteError {
  if (error instanceof PluginRouteError) return error;
  if (error instanceof DomainError) return new PluginRouteError(error.code, error.message, error.status, error.details);
  if (isAddonError(error)) return new PluginRouteError(error.code, error.message, error.status, error.details);
  return new PluginRouteError('INTERNAL', 'Something went wrong', 500);
}

/** Logs an unexpected error with ids only and rethrows it mapped. */
export function failRoute(log: { error(m: string, d?: unknown): void }, route: string, error: unknown): never {
  if (!(error instanceof DomainError) && !(error instanceof PluginRouteError) && !isAddonError(error)) {
    log.error('route failed', { code: route, name: error instanceof Error ? error.name : 'unknown' });
  }
  throw toRouteError(error);
}
