/**
 * Builder Helper Tests: change list, preview steps, save payload, palette groups, rule issue text, change type.
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { createField } from '@emforms/schema';
import { searchTypes } from '@/admin/builder/fields';
import { formDetail, formDoc } from '@/admin/test/fixtures';
import { changeList, questionCount } from './components/header/change-list';
import { locateProblem } from './components/header/locate-problem';
import { savePayload, unsavedNotifications } from './hooks/save-payload';
import { fromDetail } from './state';
import { compatibleTypes, convertField } from './tabs/build/field-settings/change-type';
import { groupTypes } from './tabs/build/palette-list';
import { previewSteps } from './tabs/build/preview/preview-steps';
import { friendlyIds, issueText } from './tabs/logic/issue-text';

describe('changeList', () => {
  it('names added, edited and removed questions by spine number', () => {
    const live = formDoc().draft;
    const next = structuredClone(live);
    next.fields[0] = { ...next.fields[0], label: 'Full name' } as (typeof next.fields)[0];
    next.fields.splice(1, 1);
    next.fields.push(createField('core/number', 'q_age', 'Age'));
    const lines = changeList(live, next);
    expect(lines).toContain('Edited 01: Full name');
    expect(lines).toContain('Added 03: Age');
    expect(lines).toContain('Removed "Email"');
    expect(changeList(live, live)).toEqual([]);
  });

  it('counts questions like the outline (no page breaks or hidden fields)', () => {
    const d = formDoc().draft;
    d.fields.push(createField('core/page_break', 'p_2', ''), createField('core/hidden', 'h_src', 'Source'));
    expect(questionCount(d)).toBe(3);
  });
});

describe('previewSteps', () => {
  it('walks pages in classic mode and questions in conversational mode', () => {
    const d = formDoc().draft;
    d.fields.splice(2, 0, createField('core/page_break', 'p_2', ''));
    expect(previewSteps(d, 'classic').map((s) => s.ids)).toEqual([['q_name', 'q_email'], ['q_topic']]);
    expect(previewSteps(d, 'conversational')).toHaveLength(3);
  });
});

describe('savePayload', () => {
  it('leaves notifications without an address out of the save', () => {
    const s = fromDetail(formDetail());
    s.settings.notify = [
      { to: [], subject: 'A', includeAnswers: true },
      { to: ['team@example.test'], subject: 'B', includeAnswers: true },
    ];
    expect(savePayload(s).settings?.notify.map((n) => n.subject)).toEqual(['B']);
    expect(unsavedNotifications(s)).toEqual([0]);
  });
});

describe('locateProblem', () => {
  it('maps save-draft settings paths to the Settings tab', () => {
    const def = formDoc().draft;
    expect(locateProblem({ path: 'settings.notify.0.to' }, def)).toEqual({ where: 'Notification 1', tab: 'settings' });
    expect(locateProblem({ path: 'draft.fields.1.label' }, def).where).toBe('02: Email');
  });
});

describe('groupTypes', () => {
  it('puts the 17 core types into four groups', () => {
    const groups = groupTypes(searchTypes(''));
    expect(groups.map((g) => g.id)).toEqual(['text', 'choice', 'opinion', 'layout']);
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(17);
  });
});

describe('issueText', () => {
  it('never prints an empty id and turns ids into spine numbers', () => {
    const def = formDoc().draft;
    def.logic = [{ id: 'r', when: { op: 'filled', left: { field: '' } }, then: [{ hide: '' }] }];
    const empty = { level: 'draft', code: 'UNKNOWN_TARGET', message: 'Question "" does not exist.' } as const;
    expect(issueText({ ...empty, path: ['logic', 0, 'then', 0] }, def)).toBe('Pick the question to hide.');
    expect(issueText({ ...empty, path: ['logic', 0, 'when'] }, def)).toBe('Pick the question this condition reads.');
    const named = { ...empty, message: 'Jumps go forward only: "q_name" must come after "q_topic".' };
    expect(issueText({ ...named, path: ['logic', 0] }, def)).toBe('Jumps go forward only: 01 must come after 03.');
  });
});

describe('change type', () => {
  it('offers close types only and keeps id, text and required', () => {
    expect(compatibleTypes('core/short_text')).toContain('core/email');
    expect(compatibleTypes('core/choice')).toEqual([]);
    const f = createField('core/short_text', 'q_a', 'Your site', { required: true });
    const next = convertField(f, 'core/url');
    expect(next).toMatchObject({ id: 'q_a', type: 'core/url', label: 'Your site', required: true });
  });
});

describe('friendlyIds', () => {
  it('names a deleted question instead of printing its id', () => {
    const def = formDoc().draft;
    expect(friendlyIds('Question "q_gone" does not exist. Pick an email question.', def)).toBe(
      'A deleted question is still used here. Pick an email question.',
    );
    expect(friendlyIds('Question "q_email" is not an email question.', def)).toBe(
      'Question 02 is not an email question.',
    );
  });
});
