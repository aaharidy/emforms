/**
 * Preview Tests (jsdom)
 */

/**
 * External Dependencies
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render as rtlRender, waitFor } from '@testing-library/react';
import type { ReactElement, ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import type { FormDefinition } from '@emforms/schema';
import { pluginAdmins } from '@/admin/test/emdash-admin.stub';
import { formDoc } from '@/admin/test/fixtures';
import { ADMIN_ME, mockRoutes } from '@/admin/test/harness';
import { Preview } from '.';

/** Renders with a fresh QueryClient (add-on slots read `admin/me`); `rerender` keeps it. */
function render(ui: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  /** Query provider wrapper. */
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return rtlRender(ui, { wrapper });
}

beforeEach(() => {
  mockRoutes({ 'admin/me': () => ADMIN_ME });
});

afterEach(() => {
  pluginAdmins.current = {};
});

/** The fixture draft with optional changes. */
function draftOf(change: (d: FormDefinition) => void = () => {}): FormDefinition {
  const d = structuredClone(formDoc().draft);
  change(d);
  return d;
}

/** The preview shadow root. */
function shadowOf(container: HTMLElement): ShadowRoot {
  const root = container.querySelector<HTMLElement>('[data-testid="emforms-preview-host"]')?.shadowRoot;
  if (!root) throw new Error('no shadow root');
  return root;
}

describe('Preview', () => {
  it('renders the real renderForm HTML and starts the runtime in preview mode', () => {
    const { container } = render(<Preview draft={draftOf()} selectedId={null} />);
    const shadow = shadowOf(container);
    const form = shadow.querySelector('form[data-emf]');
    expect(form?.getAttribute('data-form')).toBe('preview');
    expect(form?.querySelector('input[name="_token"]')?.getAttribute('value') ?? '').toBe('');
    expect(shadow.querySelector('[data-field="q_name"]')?.textContent).toContain('Your name');
  });

  it('escapes labels', () => {
    const draft = draftOf((d) => {
      if (d.fields[0]) d.fields[0].label = '<script>alert(1)</script>';
    });
    const shadow = shadowOf(render(<Preview draft={draft} selectedId={null} />).container);
    expect(shadow.querySelector('script:not([data-emf-config])')).toBeNull();
    expect(shadow.textContent).toContain('<script>alert(1)</script>');
  });

  it('tags fields hidden by logic and marks the selected one', () => {
    const draft = draftOf((d) => {
      if (d.fields[1]) d.fields[1].hiddenByDefault = true;
      d.logic = [{ id: 'r_a', when: { op: 'filled', left: { field: 'q_name' } }, then: [{ show: 'q_email' }] }];
    });
    const { container, rerender } = render(<Preview draft={draft} selectedId={null} />);
    const shadow = shadowOf(container);
    const email = shadow.querySelector('[data-field="q_email"]');
    expect(email?.getAttribute('data-emf-tag')).toBe('Hidden by logic');
    expect(shadow.querySelector('[data-field="q_name"]')?.hasAttribute('data-emf-tag')).toBe(false);
    rerender(<Preview draft={draft} selectedId="q_email" />);
    expect(email?.getAttribute('data-selected')).toBe('true');
    rerender(<Preview draft={draft} selectedId="q_name" />);
    expect(email?.hasAttribute('data-selected')).toBe(false);
  });

  it('keeps typed answers when only the selection changes', () => {
    const draft = draftOf();
    const { container, rerender } = render(<Preview draft={draft} selectedId={null} />);
    const input = shadowOf(container).querySelector<HTMLInputElement>('[data-field="q_name"] input');
    if (!input) throw new Error('no input');
    input.value = 'Lena Example';
    rerender(<Preview draft={draft} selectedId="q_email" />);
    expect(shadowOf(container).querySelector<HTMLInputElement>('[data-field="q_name"] input')?.value).toBe(
      'Lena Example',
    );
  });

  it('selects a question clicked in the preview', () => {
    const onSelect = vi.fn();
    const { container } = render(<Preview draft={draftOf()} selectedId={null} onSelect={onSelect} />);
    const label = shadowOf(container).querySelector('[data-field="q_topic"] legend, [data-field="q_topic"] label');
    if (!label) throw new Error('no label');
    fireEvent.click(label);
    expect(onSelect).toHaveBeenCalledWith('q_topic');
  });

  it('shows the empty note for a form without questions', () => {
    const shadow = shadowOf(render(<Preview draft={draftOf((d) => (d.fields = []))} selectedId={null} />).container);
    expect(shadow.querySelector('form')).toBeNull();
    expect(shadow.querySelector('.emf-admin-empty')).not.toBeNull();
  });

  it('adopts add-on theme sheets after the core themes and before the builder sheet', async () => {
    /** Records replaceSync text. */
    class FakeSheet {
      /** CSS text. */
      text = '';
      /** Stores the text. */
      replaceSync(css: string): void {
        this.text = css;
      }
    }
    vi.stubGlobal('CSSStyleSheet', FakeSheet);
    Object.defineProperty(ShadowRoot.prototype, 'adoptedStyleSheets', {
      value: [],
      writable: true,
      configurable: true,
    });
    pluginAdmins.current = {
      'emforms-acme': { emforms: { themeSheets: { 'acme/sea': '.emf{--emf-accent:#123456}' } } },
    };
    try {
      const shadow = shadowOf(render(<Preview draft={draftOf()} selectedId={null} />).container);
      await waitFor(() => {
        const texts = (shadow.adoptedStyleSheets as unknown as FakeSheet[]).map((x) => x.text);
        expect(texts.at(-2)).toBe('.emf{--emf-accent:#123456}');
      });
      const texts = (shadow.adoptedStyleSheets as unknown as FakeSheet[]).map((x) => x.text);
      expect(texts.at(-1)).toContain('emf-admin-preview-root');
    } finally {
      delete (ShadowRoot.prototype as { adoptedStyleSheets?: unknown }).adoptedStyleSheets;
      vi.unstubAllGlobals();
    }
  });
});
