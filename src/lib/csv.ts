/** A cell wrapped in quotes, with its own quotes doubled, whenever it holds a comma, quote or newline. */
function csvCell(value: string | number | null | undefined): string {
  const text = value === null || value === undefined ? '' : String(value);
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/** Rows of plain values to a CSV string -- one line per row, comma-joined, no trailing newline. */
export function toCsv(rows: (string | number | null | undefined)[][]): string {
  return rows.map((row) => row.map(csvCell).join(',')).join('\n');
}
