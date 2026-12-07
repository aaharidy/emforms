/**
 * useIssues
 *
 * Live definition checks from `@emforms/schema` (`checkDefinition`, no Zod): errors block saving, draft-level
 * issues ("Not finished") block publishing, warnings only inform.
 */

/**
 * External Dependencies
 */
import { useMemo } from 'react';

/**
 * Internal Dependencies
 */
import { type CheckIssue, checkDefinition } from '@emforms/schema';
import type { FormDefinition } from '@emforms/schema';

/** Issues grouped by the first two path parts (`fields.3`, `logic.0`, `endings.1`). */
export type IssueMap = ReadonlyMap<string, CheckIssue[]>;

/** Key of an issue: `fields.3`. */
export function issueKey(path: CheckIssue['path']): string {
  return path.slice(0, 2).join('.');
}

/** Runs the checks on every draft change. */
export function useIssues(draft: FormDefinition): IssueMap {
  return useMemo(() => {
    const out = new Map<string, CheckIssue[]>();
    let issues: CheckIssue[] = [];
    try {
      issues = checkDefinition(draft);
    } catch {
      issues = [];
    }
    for (const issue of issues) {
      const key = issueKey(issue.path);
      out.set(key, [...(out.get(key) ?? []), issue]);
    }
    return out;
  }, [draft]);
}
