'use client';

import { toCsv } from '@/lib/csv';
import { cx } from './ui';

/** Downloads the given rows as a CSV file -- no network round trip, the data is already on the page. */
export function CsvExportButton({
  filename,
  rows,
  label,
}: {
  filename: string;
  rows: (string | number | null | undefined)[][];
  label: string;
}) {
  function download() {
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <button
      type="button"
      onClick={download}
      className={cx(
        'rounded-lg border border-hairline px-2.5 py-1 text-[12px] font-bold text-muted transition',
        'hover:border-crimson/50 hover:text-crimsonText active:scale-[0.97]',
      )}
    >
      {label}
    </button>
  );
}
