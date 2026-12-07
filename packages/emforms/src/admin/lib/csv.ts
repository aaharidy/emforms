/**
 * CSV Builder
 *
 * Runs in the browser. Cells that start with `= + - @ \t \r` get a `'` prefix (CSV injection guard).
 */

/** Characters that make a spreadsheet run a formula. */
const FORMULA_START = /^[=+\-@\t\r]/;

/** Escapes one cell. */
export function csvCell(value: string): string {
  const safe = FORMULA_START.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** Joins rows into CSV text with CRLF line ends and a BOM (Excel reads UTF-8 then). */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<string>>): string {
  return `﻿${rows.map((r) => r.map(csvCell).join(',')).join('\r\n')}\r\n`;
}
