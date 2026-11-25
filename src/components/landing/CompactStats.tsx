import type { Dict } from '@/lib/i18n';
import type { LandingOverview } from '@/lib/landing';
import { SeasonSelect } from '@/components/shell/SeasonSelect';

/**
 * Season figures compressed to a single line.
 *
 * These numbers are context, not content: they tell you the season is alive and
 * then get out of the way, so they get one row instead of five cards.
 */
export function CompactStats({ data, t }: { data: LandingOverview; t: Dict }) {
  const figures = [
    data.activeTeams !== null ? `${data.activeTeams.toLocaleString()} ${t.landing.activeTeams}` : null,
    data.eventsTotal !== null ? `${data.eventsTotal.toLocaleString()} ${t.landing.events}` : null,
    data.matchesPlayed !== null ? `${data.matchesPlayed.toLocaleString()} ${t.landing.matchesPlayed}` : null,
  ].filter((part): part is string => part !== null);

  return (
    <div className="space-y-1.5 sm:space-y-0">
      {/* The season leads, and you can change it here. It used to be printed
          as plain text beside its artwork, which looked exactly like a control
          and was not one. */}
      <div className="flex justify-center rounded-xl border border-hairline bg-panel/70 px-3 py-1.5 sm:hidden">
        <SeasonSelect season={data.season} label={t.nav.season} variant="inline" />
      </div>

      {/* Tiles on a phone, one line from `sm` up. */}
      <div className="grid grid-cols-3 gap-1.5 sm:hidden">
        {figures.map((part) => {
          const [count, ...rest] = part.split(' ');

          return (
            <div key={part} className="rounded-xl border border-hairline bg-panel/70 px-1.5 py-2 text-center">
              <p className="nums text-[15px] font-bold leading-none text-ink">{count}</p>
              <p className="mt-1 text-[9.5px] uppercase leading-tight tracking-[0.06em] text-dim">
                {rest.join(' ')}
              </p>
            </div>
          );
        })}
      </div>

      <div className="hidden flex-wrap items-center justify-center gap-x-4 gap-y-2 rounded-xl border border-hairline bg-panel/70 px-5 py-3.5 text-center text-[15px] sm:flex">
        <SeasonSelect season={data.season} label={t.nav.season} variant="inline" />

        {figures.map((part) => {
          // "8,868 Active teams" -- the count carries the weight, the unit does not.
          const [count, ...rest] = part.split(' ');

          return (
            <span key={part} className="nums flex items-center gap-3">
              <span className="text-dim" aria-hidden>
                {'•'}
              </span>
              <span className="text-muted">
                <span className="font-bold text-ink">{count}</span> {rest.join(' ')}
              </span>
            </span>
          );
        })}
      </div>
    </div>
  );
}
