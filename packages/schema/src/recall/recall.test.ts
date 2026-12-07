/**
 * Recall Token and Inline Markup Tests (Node + workerd)
 */

/**
 * External Dependencies
 */
import { describe, expect, it } from 'vitest';

/**
 * Internal Dependencies
 */
import { choice, def, f } from '@/fixtures/forms.fixture';
import { inlineToText, markupToText, parseInline } from './inline';
import { recallLabel } from './label';
import { resolveRecallText } from './resolve';
import { parseRecall, recallFieldIds, recallToken, resolveRecall } from './tokens';

describe('recall tokens', () => {
  it('parses tokens and ignores look-alikes', () => {
    const text = 'Hi {{answer:q_name}}, {{answer:Q_BAD}} {{answer:q_name}} {{other:q_x}}';
    expect(parseRecall(text).map((t) => t.fieldId)).toEqual(['q_name', 'q_name']);
    expect(recallFieldIds(text)).toEqual(['q_name']);
    expect(recallToken('q_a')).toBe('{{answer:q_a}}');
    expect(parseRecall('no tokens')).toEqual([]);
  });

  it('is safe to call repeatedly (no shared regex state)', () => {
    for (let i = 0; i < 3; i++) expect(resolveRecall('{{answer:q_a}}!', () => 'x')).toBe('x!');
  });

  it('resolves to answer text and to empty for hidden or missing answers', () => {
    const d = def([f('core/short_text', 'q_name'), choice('q_c')]);
    const answers = { q_name: 'Sam', q_c: 'o_b' };
    expect(resolveRecallText('Hi {{answer:q_name}} ({{answer:q_c}})', d, answers)).toBe('Hi Sam (B)');
    expect(resolveRecallText('Hi {{answer:q_name}}', d, answers, { visible: new Set() })).toBe('Hi');
    expect(resolveRecallText('Hi {{answer:q_zz}}', d, answers)).toBe('Hi');
  });

  it('reads a fallback after | and uses it only when the answer is empty', () => {
    expect(parseRecall('Thanks, {{answer:q_name|there}}!')).toEqual([
      { kind: 'answer', fieldId: 'q_name', fallback: 'there', raw: '{{answer:q_name|there}}' },
    ]);
    expect(resolveRecall('Thanks, {{answer:q_name|there}}!', () => '')).toBe('Thanks, there!');
    expect(resolveRecall('Thanks, {{answer:q_name|there}}!', () => 'Ada')).toBe('Thanks, Ada!');
    expect(recallFieldIds('{{answer:q_a|x}} {{answer:q_b}}')).toEqual(['q_a', 'q_b']);
    expect(parseRecall('{{answer:q_a|no{braces}}}')).toEqual([]);
  });

  it('collapses an empty token with its separator instead of leaving "Thanks, !"', () => {
    const none = () => '';
    expect(resolveRecall('Thanks, {{answer:q_name}}!', none)).toBe('Thanks!');
    expect(resolveRecall('Hi {{answer:q_name}}, a few more questions.', none)).toBe('Hi, a few more questions.');
    expect(resolveRecall('Sorry to hear that, {{answer:q_name}}', none)).toBe('Sorry to hear that');
    expect(resolveRecall('{{answer:q_name}}, welcome back', none)).toBe('welcome back');
    expect(resolveRecall('Dear {{answer:q_first}} Smith', none)).toBe('Dear Smith');
    expect(resolveRecall('Line one, {{answer:q_a}}.\nNext line', none)).toBe('Line one.\nNext line');
  });
});

describe('parseInline', () => {
  it('parses bold, italic, links and recall', () => {
    expect(parseInline('**Hi** _there_ [docs](https://example.test/a) {{answer:q_a}}')).toEqual([
      { type: 'bold', children: [{ type: 'text', text: 'Hi' }] },
      { type: 'text', text: ' ' },
      { type: 'italic', children: [{ type: 'text', text: 'there' }] },
      { type: 'text', text: ' ' },
      { type: 'link', href: 'https://example.test/a', children: [{ type: 'text', text: 'docs' }] },
      { type: 'text', text: ' ' },
      { type: 'recall', token: { kind: 'answer', fieldId: 'q_a', raw: '{{answer:q_a}}' } },
    ]);
  });

  it('nests markup inside links but never links inside links', () => {
    const nodes = parseInline('[**big** link](/page)');
    expect(nodes[0]).toMatchObject({
      type: 'link',
      href: '/page',
      children: [{ type: 'bold' }, { type: 'text', text: ' link' }],
    });
  });

  it('keeps unsafe links, unmatched markers and snake_case as text', () => {
    expect(parseInline('[x](javascript:alert(1))')).toEqual([{ type: 'text', text: '[x](javascript:alert(1))' }]);
    expect(parseInline('[x](//evil.example.test)')[0]).toMatchObject({ type: 'text' });
    expect(parseInline('**open and snake_case_id')).toEqual([{ type: 'text', text: '**open and snake_case_id' }]);
    expect(parseInline('<b>raw</b>')).toEqual([{ type: 'text', text: '<b>raw</b>' }]);
  });

  it('honours backslash escapes', () => {
    expect(parseInline('\\*\\*not bold\\*\\*')).toEqual([{ type: 'text', text: '**not bold**' }]);
  });

  it('allows mailto links with a valid address only', () => {
    expect(parseInline('[mail](mailto:team@example.test)')[0]).toMatchObject({ type: 'link' });
    expect(parseInline('[mail](mailto:nobody)')[0]).toMatchObject({ type: 'text' });
  });

  it('turns nodes into plain text', () => {
    expect(markupToText('**Hi** {{answer:q_a}} [x](/y)', () => 'Sam')).toBe('Hi Sam x');
    expect(inlineToText(parseInline('_a_'))).toBe('a');
  });

  it('keeps the fallback on recall nodes; plain text uses it, or collapses an empty token', () => {
    expect(parseInline('Hi {{answer:q_a|you}}')[1]).toEqual({
      type: 'recall',
      token: { kind: 'answer', fieldId: 'q_a', fallback: 'you', raw: '{{answer:q_a|you}}' },
    });
    expect(markupToText('Thanks, **{{answer:q_a|you}}**!')).toBe('Thanks, you!');
    expect(markupToText('Thanks, {{answer:q_a}}!')).toBe('Thanks!');
  });

  it('stays fast on pathological input', () => {
    const nasty = `${'_a '.repeat(2000)}${'**'.repeat(500)}${'['.repeat(500)}`;
    const start = Date.now();
    parseInline(nasty);
    expect(Date.now() - start).toBeLessThan(200);
  });

  it('stays linear on 8x pathological input', () => {
    // Quadratic parsing took seconds here; linear takes a few ms even on a busy machine.
    const nasty = `${'_a '.repeat(16000)}${'**'.repeat(4000)}${'['.repeat(4000)}${'[x]('.repeat(2000)}`;
    const start = Date.now();
    parseInline(nasty);
    expect(Date.now() - start).toBeLessThan(200);
  });

  it('keeps markup results after the search cache', () => {
    expect(parseInline('_a_ and _b_')).toEqual(
      parseInline('_a_').concat([{ type: 'text', text: ' and ' }], parseInline('_b_')),
    );
    expect(markupToText('[a [b](https://x.test) c](https://y.test)')).toBe('[a b c](https://y.test)');
    expect(markupToText('**x** _y_ [z](https://z.test)')).toBe('x y z');
  });
});

describe('recallLabel', () => {
  const fields = [
    { id: 'q_name', label: 'What is your name?' },
    { id: 'q_mail', label: 'Your work email, {{answer:q_name}}?' },
    { id: 'q_long', label: 'A very long question label that keeps going and going on' },
  ];

  it('names the recalled question in brackets, never the raw token (B9)', () => {
    expect(recallLabel('Your work email, {{answer:q_name}}?', fields)).toBe('Your work email, [What is your name?]?');
    expect(recallLabel('Why **{{answer:q_name|you}}**?', fields)).toBe('Why [What is your name?]?');
    expect(recallLabel('About {{answer:q_mail}}', fields)).toBe('About [Your work email, …?]');
    expect(recallLabel('Re {{answer:q_long}}', fields)).toBe('Re [A very long question label that keeps g…]');
    expect(recallLabel('Gone {{answer:q_gone}}', fields)).toBe('Gone [?]');
    expect(recallLabel('Plain', fields)).toBe('Plain');
  });
});
