/**
 * Admin Test Setup
 *
 * jsdom gaps (matchMedia, ResizeObserver, adoptedStyleSheets) and cleanup after each test.
 */

/**
 * External Dependencies
 */
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

if (!window.matchMedia) {
  /** Media queries never match in tests. */
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener() {},
    removeEventListener() {},
    addListener() {},
    removeListener() {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

if (!('ResizeObserver' in window)) {
  /** No-op observer. */
  class NoopObserver {
    /** Observe. */
    observe(): void {}
    /** Unobserve. */
    unobserve(): void {}
    /** Disconnect. */
    disconnect(): void {}
  }
  (window as unknown as { ResizeObserver: typeof NoopObserver }).ResizeObserver = NoopObserver;
}

if (!window.CSS?.escape) {
  /** Minimal CSS.escape. */
  (window as unknown as { CSS: { escape: (s: string) => string } }).CSS = {
    escape: (s: string) => s.replace(/["\\]/g, '\\$&'),
  };
}
