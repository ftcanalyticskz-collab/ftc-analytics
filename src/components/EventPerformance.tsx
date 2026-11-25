import type { Dict } from '@/lib/i18n';
import type { TeamMatchView } from '@/lib/types';
import { cx, fmt } from './ui';

/**
 * How an event went, in one strip.
 *
 * Three readings side by side: the qualification record as a row of
 * win/loss blocks, the playoff record the same way, and the OPR split into the
 * autonomous and driver-controlled halves. The blocks are the point -- a
 * record of 4-1-0 tells you the count, the row tells you *which* match was
 * lost and roughly when.
 */
export function EventPerformance({
  played,
  rank,
  teamsAtEvent,
  opr,
  autoOpr,
  teleOpr,
  t,
}: {
  played: TeamMatchView[];
  rank: number | null;
  teamsAtEvent: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  t: Dict;
}) {
  const quals = played.filter((view) => view.match.level === 'qualification');
  const playoffs = played.filter((view) => view.match.level !== 'qualification');

  const auto = autoOpr ?? 0;
  const tele = teleOpr ?? 0;
  const split = auto + tele;

  return (
    <div className="grid grid-cols-1 gap-3 border-t border-hairline pt-3 lg:grid-cols-3">
      <Strip
        // The field size is not published per event here, so the rank is shown
        // on its own rather than over a guessed denominator.
        label={`${t.event.qualMatches} ${recordOf(quals)}${
          rank ? ` · ${t.common.rank} ${rank}${teamsAtEvent ? `/${teamsAtEvent}` : ''}` : ''
        }`}
        views={quals}
      />
      <Strip label={`${t.event.playoffMatches} ${playoffs.length > 0 ? recordOf(playoffs) : '--'}`} views={playoffs} />

      <div className="min-w-0">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3">
          <span className="nums text-[13.5px] font-bold text-ink">
            OPR {fmt(opr, 0)}
          </span>
          <span className="flex items-center gap-3 text-[12.5px] text-dim">
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-allianceBlue" aria-hidden /> {t.event.auto}
            </span>
            <span className="flex items-center gap-1">
              <span className="h-2 w-2 rounded-sm bg-emerald" aria-hidden /> {t.event.teleop}
            </span>
          </span>
        </div>

        {/* The split is drawn to scale, so the share of each phase is visible
            without reading either number. */}
        <span className="mt-1.5 flex h-4 w-full overflow-hidden rounded bg-panel2">
          {split > 0 ? (
            <>
              <span
                className="flex items-center justify-center bg-allianceBlue/70 text-[12.5px] font-bold text-ink"
                style={{ width: `${((auto / split) * 100).toFixed(1)}%` }}
              >
                {auto > 0 ? Math.round(auto) : ''}
              </span>
              <span
                className="flex items-center justify-center bg-emerald/60 text-[12.5px] font-bold text-void"
                style={{ width: `${((tele / split) * 100).toFixed(1)}%` }}
              >
                {tele > 0 ? Math.round(tele) : ''}
              </span>
            </>
          ) : null}
        </span>
      </div>
    </div>
  );
}

function recordOf(views: TeamMatchView[]): string {
  const wins = views.filter((view) => view.outcome === 'win').length;
  const losses = views.filter((view) => view.outcome === 'loss').length;
  const ties = views.filter((view) => view.outcome === 'tie').length;
  return `${wins}-${losses}-${ties}`;
}

function Strip({ label, views }: { label: string; views: TeamMatchView[] }) {
  return (
    <div className="min-w-0">
      <span className="nums block truncate text-[13.5px] text-muted">{label}</span>
      <span className="mt-1.5 flex h-4 w-full gap-1 overflow-hidden rounded">
        {views.length === 0 ? (
          <span className="h-full w-full rounded bg-panel2" aria-hidden />
        ) : (
          views.map((view) => (
            <span
              key={view.match.key}
              title={`${view.match.label}: ${view.ourScore ?? '--'}-${view.theirScore ?? '--'}`}
              className={cx(
                'h-full flex-1 rounded-sm',
                view.outcome === 'win'
                  ? 'bg-emerald'
                  : view.outcome === 'loss'
                    ? 'bg-allianceRed'
                    : view.outcome === 'tie'
                      ? 'bg-muted'
                      : 'bg-panel2',
              )}
            />
          ))
        )}
      </span>
    </div>
  );
}
