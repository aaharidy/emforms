/**
 * useDeviceScale
 *
 * Renders the preview at the real device width and scales it down to fit the pane, so Desktop, Tablet and Phone
 * really differ. Reports the zoom for the label under the frame.
 */

/**
 * External Dependencies
 */
import { type RefObject, useLayoutEffect, useRef, useState } from 'react';

/** Device widths in CSS pixels; desktop is the form column of a desktop page (40rem form + its padding), so the Build
 *  and Design previews lay a question out the same way, scaled to fit. */
export const DEVICE_WIDTHS = { desktop: 720, tablet: 768, phone: 390 } as const;

/** One device. */
export type Device = keyof typeof DEVICE_WIDTHS;

/** Scale of the frame and its measured height. */
export interface DeviceScale {
  /** Stage element (its width is the room we have). */
  stageRef: RefObject<HTMLDivElement | null>;
  /** Frame element (rendered at the device width). */
  frameRef: RefObject<HTMLDivElement | null>;
  /** 0–1 zoom. */
  scale: number;
  /** Width the frame is rendered at (px). */
  width: number;
  /** Unscaled frame height in px (0 until measured). */
  height: number;
}

/** Inner padding of the stage on each side. */
const STAGE_PAD = 16;

/** Fits `width` into the stage; re-measures on resize and when the form grows. */
export function useDeviceScale(device: number | null): DeviceScale {
  // null (no device) fills the room
  const stageRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  const [height, setHeight] = useState(0);
  const [room, setRoom] = useState(0);
  useLayoutEffect(() => {
    const stage = stageRef.current;
    const frame = frameRef.current;
    if (!stage || !frame) return;
    /** Recomputes the zoom and the frame height. */
    const measure = (): void => {
      const free = Math.max(0, stage.clientWidth - STAGE_PAD * 2);
      const next = device && free > 0 ? Math.min(1, free / device) : 1;
      setRoom(free);
      setScale((prev) => (Math.abs(prev - next) < 0.001 ? prev : next));
      setHeight(frame.offsetHeight);
    };
    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    ro.observe(frame);
    return () => ro.disconnect();
  }, [device]);
  return { stageRef, frameRef, scale, height, width: device ?? room };
}
