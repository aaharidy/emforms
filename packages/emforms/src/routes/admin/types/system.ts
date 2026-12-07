/**
 * Admin Route Contract: reports, dashboard, settings
 */

/**
 * Internal Dependencies
 */
import type { CounterDoc, RecentDelivery } from '@emforms/schema';
import type { AdminSettings } from '../shared/settings';

/** One day of counters. */
export type DayRow = Pick<CounterDoc, 'day' | 'views' | 'starts' | 'completes' | 'spam'>;

/** Sums over a range. */
export interface Totals {
  /** Views. */
  views: number;
  /** Starts. */
  starts: number;
  /** Completions. */
  completes: number;
  /** Spam stored. */
  spam: number;
}

/** `reports/summary`. */
export interface ReportSummary {
  /** Every day in the range (zeros filled in). */
  days: DayRow[];
  /** Totals of the range. */
  totals: Totals;
  /** Totals of the same-length range before. */
  previous: Totals;
}

/** One dashboard health item. */
export interface HealthItem {
  /** Stable id. */
  id: 'email-missing' | 'spam-cap' | 'cron-late' | 'files-missing';
  /** Severity. */
  level: 'error' | 'warning' | 'info';
  /** Form it is about, when any. */
  formId?: string;
  /** Form title, when any. */
  formTitle?: string;
}

/** One recent entry on the dashboard. */
export interface RecentEntry {
  /** Entry id. */
  id: string;
  /** Form id. */
  formId: string;
  /** Form title. */
  formTitle: string;
  /** First text answer (name or email), cut to 80 characters. */
  title: string;
  /** Unread. */
  unread: boolean;
  /** Stored at. */
  createdAt: string;
}

/** `dashboard/summary`. */
export interface DashboardSummary {
  /** Completions today (all forms). */
  today: number;
  /** Completions yesterday. */
  yesterday: number;
  /** Completions per day, last 7 days, oldest first. */
  last7: number[];
  /** Last 5 entries. */
  recent: RecentEntry[];
  /** Problems to fix. */
  health: HealthItem[];
}

/** `settings/get`. */
export interface SettingsResponse {
  /** Settings. */
  settings: AdminSettings;
  /** Last 4 characters of the Turnstile secret, or null. */
  turnstileSecretHint: string | null;
  /** System checks. */
  system: {
    /** An email provider is configured. */
    emailProvider: boolean;
    /** File store driver, or null (file questions off). */
    filesDriver: string | null;
    /** Last cron tick, or null. */
    lastTick: string | null;
    /** Plugin version. */
    version: string;
  };
}

/** One add-on row. */
export interface AddonRow {
  /** Add-on id. */
  id: string;
  /** Product name to show (the add-on's `label`, else its id capitalised). */
  label?: string;
  /** Version. */
  version: string;
  /** Turned on. */
  enabled: boolean;
  /** Skipped at boot, with the reason code. */
  skipped: string | null;
}

/** `forms/deliveries`: last 5 deliveries of a form. */
export type RecentDeliveries = RecentDelivery[];
