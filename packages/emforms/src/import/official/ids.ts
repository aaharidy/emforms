/**
 * Id Mapping for Imports
 *
 * Official field names and option values are free text; emforms ids match `^[a-z][a-z0-9_]{0,30}$`, never `end`.
 */

/**
 * Internal Dependencies
 */
import { ID_PATTERN, RESERVED_IDS } from '@emforms/schema';

/** Makes ids from free text, unique within one scope. */
export function idMaker(prefix: string): (raw: string) => string {
  const used = new Set<string>();
  return (raw) => {
    let base = raw
      .normalize('NFKD')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '');
    if (!/^[a-z]/.test(base)) base = `${prefix}${base}`;
    base = base.slice(0, 31).replace(/_+$/g, '') || prefix.replace(/_+$/g, '');
    let id = base;
    for (let n = 2; used.has(id) || RESERVED_IDS.includes(id) || !ID_PATTERN.test(id); n++) {
      const tail = `_${n}`;
      id = `${base.slice(0, 31 - tail.length)}${tail}`;
    }
    used.add(id);
    return id;
  };
}
