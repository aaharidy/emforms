/**
 * New Form Defaults Tests (Node + workerd): the default team notification
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { defaultFormSettings } from '@emforms/schema';
import { settingsSchema } from '@/routes/admin/shared/settings';
import { defaultSettings, teamNotification } from './defaults';

/** Site settings with every default. */
const SITE = settingsSchema.parse({});

describe('defaultSettings team notification', () => {
  it('emails each new entry to the team address', () => {
    const out = defaultSettings(SITE, null, { to: 'Owner@Example.test', title: 'Contact us' });
    expect(out.notify).toEqual([
      { to: ['owner@example.test'], subject: 'New entry: Contact us', includeAnswers: true },
    ]);
  });

  it('adds no rule without a valid address', () => {
    expect(defaultSettings(SITE, null).notify).toEqual([]);
    expect(defaultSettings(SITE, null, { to: 'not an address', title: 'X' }).notify).toEqual([]);
  });

  it("keeps a template's own rules", () => {
    const own = { ...defaultFormSettings(), notify: [teamNotification('sales@example.test', 'Leads')] };
    expect(defaultSettings(SITE, own, { to: 'owner@example.test', title: 'Leads' }).notify).toEqual(own.notify);
  });
});
