/**
 * Subrequest Budget + Backoff (D35, ARCHITECTURE §6.4)
 *
 * Each `ctx.http` call = 3 subrequests (2 DoH + the call); D1/KV calls count too. Workers Free: start a target only
 * while ≤ 40; Workers Paid: ≤ 900; Node: no cap (only the run's wall time).
 */

/**
 * Internal Dependencies
 */
import { DAY_MS, HOUR_MS, MINUTE_MS } from '@/engine/time';

/** Retry waits after attempt 1..6; the 7th failure is `dead`. */
export const BACKOFF_MS = [MINUTE_MS, 5 * MINUTE_MS, 30 * MINUTE_MS, 2 * HOUR_MS, 12 * HOUR_MS, 24 * HOUR_MS];

/** Max rate-limit / Retry-After deferrals per target (no attempt used). */
export const MAX_DEFERRALS = 10;

/** Wait between checks of a paused delivery (refused key, unreadable secret, add-on off). */
export const PAUSE_MS = HOUR_MS;

/** A paused delivery gives up (failed) when its entry is older than this. */
export const PAUSE_LIMIT_MS = 30 * DAY_MS;

/** Subrequests per outbound call. */
export const SUBREQUESTS_PER_CALL = 3;

/** Where deliveries run: Cloudflare Workers Free or Paid, or a Node server (no per-invocation cap). */
export type DeliveryPlan = 'workers-free' | 'workers-paid' | 'node';

/** Per-invocation caps of each plan: subrequests (D35) and jobs one cron run may start. */
export const PLAN_LIMITS: Record<DeliveryPlan, { subrequests: number; jobsPerRun: number }> = {
  'workers-free': { subrequests: 40, jobsPerRun: 25 },
  'workers-paid': { subrequests: 900, jobsPerRun: 200 },
  node: { subrequests: Number.POSITIVE_INFINITY, jobsPerRun: 500 },
};

/** The plan for this runtime: the `workersPlan` option counts only on Workers; Node has no subrequest cap. */
export function deliveryPlanFor(workersPlan: 'free' | 'paid', userAgent: string | undefined): DeliveryPlan {
  if (userAgent !== 'Cloudflare-Workers') return 'node';
  return workersPlan === 'paid' ? 'workers-paid' : 'workers-free';
}

/** Running subrequest count of one invocation. */
export interface SubrequestBudget {
  /** Used so far. */
  used: number;
  /** Hard stop. */
  limit: number;
  /** Reserves `n`; false (nothing reserved) when it would pass the limit. */
  spend(n: number): boolean;
}

/** Creates a budget; `used` starts at what the request already spent (its queries). */
export function createBudget(plan: DeliveryPlan, used = 0): SubrequestBudget {
  return {
    used,
    limit: PLAN_LIMITS[plan].subrequests,
    /** Reserves `n` subrequests. */
    spend(n) {
      if (this.used + n > this.limit) return false;
      this.used += n;
      return true;
    },
  };
}

/** Wait before the next attempt after `attempt` failures; null = give up (`dead`). */
export function backoffAfter(attempt: number): number | null {
  return BACKOFF_MS[attempt - 1] ?? null;
}

/** Parses `Retry-After` (seconds or HTTP date) into ms; default 60 s, capped at 24 h. */
export function retryAfterMs(header: string | null, now: number): number {
  if (!header) return MINUTE_MS;
  const secs = Number(header);
  const ms = Number.isFinite(secs) ? secs * 1000 : Date.parse(header) - now;
  return Number.isFinite(ms) ? Math.min(Math.max(1000, ms), 24 * HOUR_MS) : MINUTE_MS;
}
