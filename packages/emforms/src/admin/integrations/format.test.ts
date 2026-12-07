/**
 * Integrations Format Tests
 *
 * Catalog tiles stay distinct when labels share their first letters (V3-31).
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { tileLetters } from './format';

const CATALOG = ['Webhooks', 'Zapier', 'Make', 'n8n', 'Mailchimp', 'MailerLite', 'HubSpot', 'Google Sheets'];

describe('tileLetters', () => {
  it('gives Make, Mailchimp and MailerLite three different tiles (never three "MA")', () => {
    const tiles = ['Make', 'Mailchimp', 'MailerLite'].map((l) => tileLetters(l, CATALOG));
    expect(tiles).toEqual(['MK', 'MC', 'ML']);
    expect(new Set(CATALOG.map((l) => tileLetters(l, CATALOG))).size).toBe(CATALOG.length);
  });

  it('keeps the old letters when nothing clashes or no list is given', () => {
    expect(tileLetters('Zapier', CATALOG)).toBe('ZA');
    expect(tileLetters('Google Sheets', CATALOG)).toBe('GS');
    expect(tileLetters('Mailchimp')).toBe('MA');
  });
});
