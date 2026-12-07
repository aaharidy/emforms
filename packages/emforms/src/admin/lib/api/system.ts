/**
 * System, Settings and Reports API
 */

/**
 * Internal Dependencies
 */
import type {
  AddonRow,
  AdminSettings,
  DashboardSummary,
  MeResponse,
  ReportSummary,
  SettingsResponse,
} from '@/routes/admin/types';
import { get, post } from './client';

/** Who is signed in. */
export function getMe(): Promise<MeResponse> {
  return get<MeResponse>('admin/me');
}

/** Daily counters for a range. */
export function reportSummary(formId: string, from: string, to: string): Promise<ReportSummary> {
  return post<ReportSummary>('reports/summary', { formId, from, to });
}

/** Dashboard widgets data. */
export function dashboardSummary(): Promise<DashboardSummary> {
  return get<DashboardSummary>('dashboard/summary');
}

/** Settings and system checks. */
export function getSettings(): Promise<SettingsResponse> {
  return get<SettingsResponse>('settings/get');
}

/** Saves settings; `turnstileSecret` undefined keeps it, null clears it. */
export function saveSettings(
  settings: AdminSettings,
  turnstileSecret?: string | null,
): Promise<{ saved: boolean; turnstileSecretHint: string | null }> {
  return post('settings/save', turnstileSecret === undefined ? { settings } : { settings, turnstileSecret });
}

/** Sends a test email. */
export function sendTestEmail(to: string): Promise<{ sent: boolean }> {
  return post('settings/test-email', { to });
}

/** Lists add-ons. */
export function listAddons(): Promise<AddonRow[]> {
  return get<AddonRow[]>('addons/list');
}

/** Turns an add-on on or off. */
export function setAddonState(id: string, enabled: boolean): Promise<{ id: string; enabled: boolean }> {
  return post('addons/state', { id, enabled });
}
