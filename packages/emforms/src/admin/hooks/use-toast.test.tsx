/**
 * Toast Tests
 *
 * A toast's action (Undo, View live form) runs once and closes that toast.
 */

/**
 * External Dependencies
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Internal Dependencies
 */
import { emformsToasts, showToast } from '@emforms/sdk/admin-ui';

describe('showToast', () => {
  afterEach(() => vi.restoreAllMocks());

  it('runs the action and closes its own toast', () => {
    const add = vi.spyOn(emformsToasts, 'add').mockReturnValue('toast-1');
    const close = vi.spyOn(emformsToasts, 'close').mockImplementation(() => undefined);
    const undo = vi.fn();
    showToast({ title: 'Deleted question 02', action: { label: 'Undo', onClick: undo } });
    const options = add.mock.calls[0]?.[0] as { actions?: Array<{ onClick: () => void }> };
    options.actions?.[0]?.onClick();
    expect(undo).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledWith('toast-1');
  });

  it('closes before the action runs, and a second press does nothing (I3-01)', () => {
    vi.spyOn(emformsToasts, 'add').mockReturnValue('toast-3');
    const order: string[] = [];
    vi.spyOn(emformsToasts, 'close').mockImplementation(() => {
      order.push('close');
    });
    showToast({ title: 'Moved to trash', action: { label: 'Undo', onClick: () => order.push('undo') } });
    const options = vi.mocked(emformsToasts.add).mock.calls[0]?.[0] as { actions?: Array<{ onClick: () => void }> };
    options.actions?.[0]?.onClick();
    options.actions?.[0]?.onClick();
    expect(order).toEqual(['close', 'undo']);
  });

  it('keeps toasts with an action on screen longer', () => {
    const add = vi.spyOn(emformsToasts, 'add').mockReturnValue('toast-2');
    showToast({ title: 'Saved' });
    showToast({ title: 'Deleted', action: { label: 'Undo', onClick: () => undefined } });
    const timeouts = add.mock.calls.map(([options]) => (options as { timeout?: number }).timeout);
    expect(timeouts).toEqual([4000, 6000]);
  });
});
