/** A byte-order mark, so spreadsheet apps read the CSV as UTF-8 (å, ä, ö). */
const BOM = String.fromCharCode(0xfeff);

/** Quotes a CSV cell and defuses spreadsheet formulas (CSV injection). */
export function csvCell(value: unknown): string {
  let text = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n;]/.test(text) || text !== text.trim() ? `"${text.replaceAll('"', '""')}"` : text;
}

/** A whole file that spreadsheet apps open as it is. */
export const toCsv = (rows: readonly (readonly unknown[])[]): string =>
  `${BOM}${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;

/** A file name out of a title, in any language. */
export const fileNameOf = (title: string, fallback: string): string =>
  title.replace(/[^\p{L}\p{N}]+/gu, '-').slice(0, 40) || fallback;
