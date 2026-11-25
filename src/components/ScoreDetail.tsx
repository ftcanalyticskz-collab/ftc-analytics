import type { MatchScoreBreakdown } from '@/lib/types';
import { detailRows } from '@/lib/scoreRows';
import type { Dict } from '@/lib/i18n';
import { Empty, Panel, cx } from './ui';

/**
 * What the two alliances actually did, field by field.
 *
 * The phase totals above this say *how much*; this says *how*. The rows are
 * whatever the provider publishes for that season -- hive and garden in
 * BioBuzz, artifacts and patterns in Decode -- so nothing is hardcoded to one
 * game and a new season needs no change here.
 *
 * Fields already shown as phase totals are left out, as are the per-robot
 * duplicates of a combined figure, which otherwise double every row.
 */
export function ScoreDetail({
  red,
  blue,
  t,
}: {
  red: MatchScoreBreakdown;
  blue: MatchScoreBreakdown;
  t: Dict;
}) {
  const rows = detailRows(red.raw, blue.raw);

  if (rows.length === 0) {
    return (
      <Panel title={t.event.scoreDetail}>
        <Empty>{t.tabs.noDataYet}</Empty>
      </Panel>
    );
  }

  return (
    <Panel title={t.event.scoreDetail} bodyClassName="p-0">
      <div className="scroll-thin overflow-auto">
        <table className="w-full text-left text-[13.5px]">
          <thead className="bg-panel2 text-dim">
            <tr>
              <th className="w-full px-3 py-2 font-semibold">{t.event.scoreItem}</th>
              <th className="w-28 px-3 py-2 text-right font-semibold text-allianceRed">{t.event.redAlliance}</th>
              <th className="w-28 px-3 py-2 text-right font-semibold text-allianceBlue">{t.event.blueAlliance}</th>
            </tr>
          </thead>
          <tbody className="nums divide-y divide-hairline">
            {rows.map((row) => (
              <tr key={row.key} className="transition-colors hover:bg-panel2/60">
                <td className="px-3 py-2 text-muted">{row.label}</td>
                <Cell value={row.red} other={row.blue} alliance="red" />
                <Cell value={row.blue} other={row.red} alliance="blue" />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function Cell({
  value,
  other,
  alliance,
}: {
  value: number | boolean | null;
  other: number | boolean | null;
  alliance: 'red' | 'blue';
}) {
  const ahead = typeof value === 'number' && typeof other === 'number' && value > other;

  return (
    <td
      className={cx(
        'px-3 py-2 text-right',
        ahead ? (alliance === 'red' ? 'font-bold text-allianceRed' : 'font-bold text-allianceBlue') : 'text-ink',
      )}
    >
      {value === null ? '--' : typeof value === 'boolean' ? (value ? '✓' : '✗') : value}
    </td>
  );
}
