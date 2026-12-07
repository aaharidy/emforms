/**
 * Add-on Error and apiVersion 1.1 Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { isApiCompatible, SDK_API_VERSION } from './api-version';
import { AddonError, isAddonError } from './errors';

describe('isAddonError', () => {
  it('accepts an AddonError and any error with a stable code and a 4xx/5xx status', () => {
    expect(isAddonError(new AddonError('PRO_REQUIRED', 'Needs Pro', 403))).toBe(true);
    const duck = Object.assign(new Error('Too many'), { code: 'FORM_FULL', status: 409 });
    expect(isAddonError(duck)).toBe(true);
  });

  it('refuses plain errors, lower-case codes, bad statuses and non-errors', () => {
    expect(isAddonError(new Error('x'))).toBe(false);
    expect(isAddonError(Object.assign(new Error('x'), { code: 'bad_code', status: 400 }))).toBe(false);
    expect(isAddonError(Object.assign(new Error('x'), { code: 'OK_CODE', status: 302 }))).toBe(false);
    expect(isAddonError({ code: 'OK_CODE', status: 400, message: 'not an Error' })).toBe(false);
  });

  it('defaults to 400 and keeps details', () => {
    const e = new AddonError('VALIDATION_FAILED', 'Check the caps', undefined, { errors: [] });
    expect([e.status, e.details]).toEqual([400, { errors: [] }]);
  });
});

describe('apiVersion 1.4', () => {
  it('still accepts 1.0-1.3 add-ons and accepts ^1.4, refuses ^1.5 and ^2', () => {
    expect(SDK_API_VERSION).toBe('1.4.0');
    expect(isApiCompatible('^1')).toBe(true);
    expect(isApiCompatible('^1.0.0')).toBe(true);
    expect(isApiCompatible('^1.1')).toBe(true);
    expect(isApiCompatible('^1.2')).toBe(true);
    expect(isApiCompatible('^1.3')).toBe(true);
    expect(isApiCompatible('^1.4')).toBe(true);
    expect(isApiCompatible('^1.5')).toBe(false);
    expect(isApiCompatible('^2')).toBe(false);
  });
});
