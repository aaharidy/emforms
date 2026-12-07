/**
 * Dashboard Summary
 *
 * Data for the two dashboard widgets: recent entries and forms health.
 */

/**
 * External Dependencies
 */
import { z } from 'zod';

/**
 * Internal Dependencies
 */
import { STATE_KEY } from '@emforms/schema';
import type { FormDoc } from '@emforms/schema';
import { readWindowed } from '@/routes/admin/entries/service/window';
import { defineAdminRoute } from '@/routes/admin/shared/define-route';
import type { AdminRepository } from '@/routes/admin/shared/repo-types';
import { capabilitiesFor } from '@/routes/admin/shared/roles';
import { addDays, dayKey, dayKeys } from '@/routes/admin/shared/time';
import type { DashboardSummary, HealthItem, RecentEntry } from '@/routes/admin/types';

/** Forms read for the widgets (newest changes first). */
const MAX_FORMS = 10;

/** Cron counts as late after 10 minutes. */
const CRON_LATE_MS = 10 * 60 * 1000;

/** Facts the health check needs from outside the repository. */
export interface HealthFacts {
  /** An email provider is set. */
  emailProvider: boolean;
  /** File store driver, or null. */
  filesDriver: string | null;
  /** Last cron tick. */
  lastTick: string | null;
}

/** First short text or email answer, cut to 80 characters. */
function entryTitle(form: FormDoc, answers: Record<string, unknown>): string {
  for (const f of form.draft.fields) {
    const v = answers[f.id];
    if ((f.type === 'core/short_text' || f.type === 'core/email') && typeof v === 'string' && v.trim()) {
      return v.slice(0, 80);
    }
  }
  return '';
}

/** Lists problems with a fix link. */
export function healthItems(
  forms: Array<{ id: string; doc: FormDoc }>,
  today: Map<string, number>,
  spamPerDay: number,
  facts: HealthFacts,
  now: Date,
): HealthItem[] {
  const out: HealthItem[] = [];
  const live = forms.filter((f) => f.doc.publishedRev !== null);
  if (!facts.emailProvider && live.some((f) => f.doc.settings.notify.length || f.doc.settings.autoresponder)) {
    out.push({ id: 'email-missing', level: 'warning' });
  }
  if (!facts.filesDriver && live.some((f) => f.doc.draft.fields.some((q) => q.type === 'core/file'))) {
    out.push({ id: 'files-missing', level: 'warning' });
  }
  if (!facts.lastTick || now.getTime() - Date.parse(facts.lastTick) > CRON_LATE_MS) {
    out.push({ id: 'cron-late', level: 'warning' });
  }
  for (const f of live) {
    if (spamPerDay > 0 && (today.get(f.id) ?? 0) >= spamPerDay) {
      out.push({ id: 'spam-cap', level: 'info', formId: f.id, formTitle: f.doc.title });
    }
  }
  return out;
}

/** Builds the dashboard summary. DB: 1 + 2 per form (max 10 forms). */
export async function dashboardSummary(
  repo: AdminRepository,
  spamPerDay: number,
  facts: HealthFacts,
  now: Date,
): Promise<DashboardSummary> {
  const forms = (await repo.forms.listAll())
    .filter((f) => f.doc.publishedRev !== null)
    .sort((a, b) => b.doc.updatedAt.localeCompare(a.doc.updatedAt))
    .slice(0, MAX_FORMS);
  const days = dayKeys(addDays(now, -6), now);
  const todayKey = dayKey(now);
  const last7 = days.map(() => 0);
  const spamToday = new Map<string, number>();
  const recent: RecentEntry[] = [];
  await Promise.all(
    forms.map(async ({ id, doc }) => {
      const [counters, page] = await Promise.all([
        repo.counters.range(id, days),
        readWindowed(repo, {
          formId: id,
          statuses: ['new', 'read'],
          lower: addDays(now, -30).toISOString(),
          upper: addDays(now, 1).toISOString(),
          limit: 5,
        }),
      ]);
      for (const c of counters) {
        const i = days.indexOf(c.day);
        if (i >= 0) last7[i] = (last7[i] ?? 0) + (c.completes || 0);
        if (c.day === todayKey) spamToday.set(id, c.spam || 0);
      }
      for (const e of page.items) {
        const title = entryTitle(doc, e.doc.answers);
        recent.push({
          id: e.id,
          formId: id,
          formTitle: doc.title,
          title,
          unread: e.doc.status === 'new',
          createdAt: e.doc.createdAt,
        });
      }
    }),
  );
  recent.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return {
    today: last7[6] ?? 0,
    yesterday: last7[5] ?? 0,
    last7,
    recent: recent.slice(0, 5),
    health: healthItems(forms, spamToday, spamPerDay, facts, now),
  };
}

/** Builds the route with the plugin's file driver. */
export function dashboardRoute(filesDriver: string | null) {
  return defineAdminRoute({
    method: 'GET',
    input: z.object({}),
    action: 'forms.edit',
    /** Reads facts from the context, then the summary. */
    run: async ({ repo, deps, settings, now, ctx }) => {
      const lastTick = await ctx.kv.get<string>(STATE_KEY.lastTick);
      const out = await dashboardSummary(
        repo,
        deps.config.spamPerDay,
        { emailProvider: Boolean(ctx.email), filesDriver, lastTick },
        now,
      );
      // Names in recent entries are personal data: only roles that may view entries get them.
      return capabilitiesFor(ctx.user?.role ?? 0, settings.general.entriesRole).viewEntries
        ? out
        : { ...out, recent: [] };
    },
  });
}
