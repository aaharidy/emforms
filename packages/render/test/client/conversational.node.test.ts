// @vitest-environment jsdom
/**
 * Conversational Mode Tests (jsdom, Node only)
 */

/**
 * External Dependencies
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { survey } from '../fixtures/survey.fixture';
import { control, convReady, key, liveText, mount, shell, type } from '../support/dom';

/** Shells currently shown. */
function visibleSteps(form: HTMLFormElement): string[] {
  return Array.from(form.querySelectorAll<HTMLElement>('[data-emf-step]'))
    .filter((s) => !s.hidden)
    .map((s) => s.dataset.field ?? '');
}

/** Starts the survey and waits for the chunk. */
async function start(): Promise<HTMLFormElement> {
  const form = mount(survey);
  await convReady(form);
  return form;
}

describe('conversational runtime', () => {
  beforeEach(() =>
    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('{"token":"t"}', { status: 200 })),
    ),
  );
  afterEach(() => vi.unstubAllGlobals());

  it('shows one question with OK, the progress bar and keyboard hints', async () => {
    const form = await start();
    expect(visibleSteps(form)).toEqual(['q_name']);
    const next = form.querySelector<HTMLElement>('[data-emf-next]');
    expect(next?.hidden).toBe(false);
    expect(next?.textContent).toBe('OK');
    expect(form.querySelector<HTMLElement>('[data-emf-submit]')?.hidden).toBe(true);
    expect(form.querySelector<HTMLElement>('[data-emf-progress]')?.hidden).toBe(false);
    expect(form.querySelector<HTMLElement>('[data-emf-hint]')?.hidden).toBe(false);
    expect(control(form, 'q_color', 'green').getAttribute('aria-keyshortcuts')).toBe('B');
  });

  it('Enter on an empty required question shows the error and stays', async () => {
    const form = await start();
    const e = key(control(form, 'q_name'), 'Enter');
    expect(e.defaultPrevented).toBe(true);
    expect(visibleSteps(form)).toEqual(['q_name']);
    expect(shell(form, 'q_name').querySelector('[data-emf-error]')?.textContent).toBe('Enter your answer.');
    // the field reads its own error; no "1 answers need a fix." on top of it
    await new Promise((r) => setTimeout(r, 60));
    expect(form.querySelector('[data-emf-live]')?.textContent).not.toContain('need a fix');
  });

  it('Enter moves on, focuses the next heading and announces the position', async () => {
    const form = await start();
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    expect(visibleSteps(form)).toEqual(['q_rec']);
    expect(document.activeElement).toBe(shell(form, 'q_rec').querySelector('legend'));
    expect(shell(form, 'q_rec').querySelector('[data-emf-recall]')?.textContent).toBe('Sam');
    await liveText(form, 'Question 2 of 6');
  });

  it('letter keys pick options only inside the current group', async () => {
    const form = await start();
    const name = control(form, 'q_name');
    const typed = key(name, 'y');
    expect(typed.defaultPrevented).toBe(false);
    type(name, 'Sam');
    key(name, 'Enter');
    const legend = shell(form, 'q_rec').querySelector('legend') as HTMLElement;
    key(legend, 'n');
    expect(control(form, 'q_rec', 'no').checked).toBe(true);
    expect(key(legend, 'Enter').defaultPrevented).toBe(true);
    expect(visibleSteps(form)).toEqual(['q_why']);
  });

  it('ignores shortcut keys with modifiers', async () => {
    const form = await start();
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    const legend = shell(form, 'q_rec').querySelector('legend') as HTMLElement;
    key(legend, 'y', { ctrlKey: true });
    expect(control(form, 'q_rec', 'yes').checked).toBe(false);
  });

  it('Shift+Enter in a long answer keeps typing', async () => {
    const form = await start();
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    control(form, 'q_rec', 'no').click();
    key(control(form, 'q_rec', 'no'), 'Enter');
    const area = form.querySelector('textarea') as HTMLTextAreaElement;
    expect(key(area, 'Enter', { shiftKey: true }).defaultPrevented).toBe(false);
    expect(visibleSteps(form)).toEqual(['q_why']);
  });

  it('follows jump rules and Back walks the path', async () => {
    const form = await start();
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    control(form, 'q_rec', 'yes').click();
    key(control(form, 'q_rec', 'yes'), 'Enter');
    expect(visibleSteps(form)).toEqual(['q_color']);
    // the counter follows the path: the skipped question is not counted, and the badge says the same number
    await liveText(form, 'Question 3 of 6');
    expect(shell(form, 'q_color').querySelector('.emf-qnum')?.textContent).toBe('3');
    control(form, 'q_color', 'blue').click();
    key(control(form, 'q_color', 'blue'), 'Enter');
    control(form, 'q_nps', '10').click();
    key(control(form, 'q_nps', '10'), 'Enter');
    expect(visibleSteps(form)).toEqual(['q_bye']);
    await liveText(form, 'Question 5 of 5');
    expect(form.querySelector<HTMLElement>('[data-emf-submit]')?.hidden).toBe(false);
    form.querySelector<HTMLElement>('[data-emf-back]')?.click();
    expect(visibleSteps(form)).toEqual(['q_nps']);
  });

  it('ends early when a rule ends the form after a question', async () => {
    const rules = [
      ...survey.definition.logic,
      {
        id: 'r_red',
        at: 'q_color',
        when: { op: 'eq' as const, left: { field: 'q_color' }, right: { value: 'red' } },
        then: [{ jump: 'end' as const }],
      },
    ];
    const form = mount({ ...survey, definition: { ...survey.definition, logic: rules } });
    await convReady(form);
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    control(form, 'q_rec', 'yes').click();
    key(control(form, 'q_rec', 'yes'), 'Enter');
    control(form, 'q_color', 'red').click();
    expect(form.querySelector<HTMLElement>('[data-emf-submit]')?.hidden).toBe(false);
    expect(form.querySelector<HTMLElement>('[data-emf-next]')?.hidden).toBe(true);
    control(form, 'q_color', 'blue').click();
    expect(form.querySelector<HTMLElement>('[data-emf-next]')?.hidden).toBe(false);
  });

  it('arrow keys step from the heading', async () => {
    const form = await start();
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    key(document.activeElement as Element, 'ArrowUp');
    expect(visibleSteps(form)).toEqual(['q_name']);
  });

  it('typing on a text heading moves focus into the input', async () => {
    const form = await start();
    type(control(form, 'q_name'), 'Sam');
    key(control(form, 'q_name'), 'Enter');
    control(form, 'q_rec', 'no').click();
    key(control(form, 'q_rec', 'no'), 'Enter');
    const label = shell(form, 'q_why').querySelector('label') as HTMLElement;
    label.focus();
    key(label, 'H');
    expect(document.activeElement).toBe(form.querySelector('textarea'));
  });
});
