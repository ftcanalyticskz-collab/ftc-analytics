import type { MatchScoreBreakdown } from '@/lib/types';
import { phaseRows, rpFlags } from '@/lib/scoreRows';
import type { Dict } from '@/lib/i18n';
import { PhaseScoreTable } from './PhaseScoreTable';
import { RpFlagStrip } from './RpFlagStrip';
import { Empty, Panel } from './ui';

/**
 * What the two alliances actually did, task by task.
 *
 * The phase totals above this say *how much*; this says *how*. The rows are
 * whatever the provider publishes for that season -- hive and garden in
 * BioBuzz, artifacts and patterns in Decode -- so nothing is hardcoded to one
 * game and a new season needs no change here.
 *
 * Same table as the popup over the schedule, so a score read in one place
 * reads the same in the other.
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
  const rows = phaseRows(red.raw, blue.raw);
  // Итоги идут в RP: победа -- три очка рейтинга, и без них полоска врёт.
  const flags = rpFlags(red.raw, blue.raw, red.total, blue.total);
  const redWon = (red.total ?? 0) > (blue.total ?? 0);
  const blueWon = (blue.total ?? 0) > (red.total ?? 0);

  if (rows.length === 0) {
    return (
      <Panel title={t.event.scoreDetail}>
        <Empty>{t.tabs.noDataYet}</Empty>
      </Panel>
    );
  }

  return (
    <Panel title={t.event.scoreDetail} bodyClassName="space-y-2 p-2 sm:p-3">
      <PhaseScoreTable
        rows={rows}
        redWon={redWon}
        blueWon={blueWon}
        labels={{
          item: t.event.scoreItem,
          auto: t.event.auto,
          teleop: t.event.teleop,
          red: t.event.redAlliance,
          blue: t.event.blueAlliance,
        }}
      />
      {flags.length > 0 && (
        <div className="grid grid-cols-2 gap-2">
          <RpFlagStrip flags={flags} alliance="red" />
          <RpFlagStrip flags={flags} alliance="blue" />
        </div>
      )}
    </Panel>
  );
}
