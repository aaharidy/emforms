/**
 * Admin Route Contract
 *
 * Response shapes shared by the admin routes and the React admin (`import type` only on the admin side).
 */

export type { AdminSettings } from '../shared/settings';
export type { Capabilities } from '../shared/roles';
export type * from './deliveries';
export type * from './entries';
export type * from './forms';
export type * from './system';
