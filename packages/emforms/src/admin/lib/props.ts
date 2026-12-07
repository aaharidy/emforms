/**
 * Prop Helpers
 *
 * base-ui render props pass `className: string | undefined`; Kumo types under `exactOptionalPropertyTypes` refuse it.
 */

/** Props with undefined values removed. */
export type Defined<T> = { [K in keyof T]: Exclude<T[K], undefined> };

/** Drops undefined keys so base-ui render props fit Kumo prop types. */
export function defined<T extends object>(props: T): Defined<T> {
  return Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined)) as Defined<T>;
}
