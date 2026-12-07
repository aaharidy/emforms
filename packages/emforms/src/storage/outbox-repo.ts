/**
 * Outbox + Jobs Repositories
 *
 * Outbox index `[state, runAt]`; one doc per entry (`job_<entryId>`). Due jobs are read in a bounded `runAt` window.
 */

/**
 * EmDash / Astro Dependencies
 */
import type { StorageCollection } from 'emdash';

/**
 * Internal Dependencies
 */
import { type JobDoc, MAX_PAGE_SIZE, type OutboxJob } from '@emforms/schema';
import type { JobsRepo, OutboxRepo } from '@/engine/ports';

/** Builds the outbox repo. */
export function createOutboxRepo(outbox: StorageCollection): OutboxRepo {
  return {
    /** Writes a job. DB: 1. */
    async put(id, job) {
      await outbox.put(id, job);
    },
    /** Reads a job. DB: 1. */
    async get(id) {
      return (await outbox.get(id)) as OutboxJob | null;
    },
    /** Pending jobs due in the window, oldest first. DB: 1. */
    async due(window, limit) {
      const res = await outbox.query({
        where: { state: 'pending', runAt: { gte: window.from, lte: window.to } },
        orderBy: { runAt: 'asc' },
        limit: Math.max(1, Math.min(limit, MAX_PAGE_SIZE)),
      });
      return res.items.map((i) => ({ id: i.id, doc: i.data as OutboxJob }));
    },
    /** Saves progress. DB: 1. */
    async save(id, job) {
      await outbox.put(id, job);
    },
    /** Deletes jobs. DB: 1. */
    async deleteMany(ids) {
      return ids.length ? outbox.deleteMany(ids) : 0;
    },
  };
}

/** Builds the jobs repo. */
export function createJobsRepo(jobs: StorageCollection): JobsRepo {
  return {
    /** Reads one job. DB: 1. */
    async get(id) {
      return (await jobs.get(id)) as JobDoc | null;
    },
    /** Writes one job. DB: 1. */
    async put(id, job) {
      await jobs.put(id, job);
    },
  };
}
