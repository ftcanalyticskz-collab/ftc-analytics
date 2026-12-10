'use client';

import { useSearchParams } from 'next/navigation';
import { LocaleLink } from '@/components/LocaleLink';
import type { AwardRow } from '@/lib/types';
import type { Dict, Lang } from '@/lib/i18n';
import { CATEGORY_LABEL, allianceRole, awardMeta, categoryRank, placementLabel } from '@/lib/awards';
import { EmptyState } from './EmptyState';
import { TeamAvatar } from './TeamAvatar';
import { Panel, cx } from './ui';

interface AwardGroup {
  label: string;
  icon: string;
  category: ReturnType<typeof awardMeta>['category'];
  rows: AwardRow[];
}

/**
 * Одна карточка на награду, места внутри по порядку.
 *
 * Плоский список повторял название награды столько раз, сколько мест она
 * имеет, и «кто взял Inspire» приходилось искать глазами по всему списку.
 */
function groupAwards(rows: AwardRow[]): AwardGroup[] {
  const groups = new Map<string, AwardGroup>();

  for (const row of rows) {
    const meta = awardMeta(row.name);
    const existing = groups.get(meta.label);
    if (existing) existing.rows.push(row);
    else groups.set(meta.label, { label: meta.label, icon: meta.icon, category: meta.category, rows: [row] });
  }

  for (const group of groups.values()) {
    group.rows.sort((a, b) => (a.series || 1) - (b.series || 1));
  }

  return [...groups.values()].sort(
    (a, b) => categoryRank(a.category) - categoryRank(b.category) || a.label.localeCompare(b.label),
  );
}

/**
 * Awards at one event, structured the way the Competition Manual separates
 * them.
 *
 * Tournament results and judged awards are different kinds of outcome and are
 * split accordingly: the winning and finalist alliances are a bracket result
 * with seats on an alliance, while judged awards are ranked 1st-3rd within a
 * category. How many judged tiers an event hands out scales with its size, so
 * the tiers that exist are rendered and no placeholder is invented for the
 * ones that do not.
 */
export function EventAwards({
  awards,
  names,
  season,
  lang,
  t,
}: {
  awards: AwardRow[];
  /** Team names by number: an award row carries only the number. */
  names: Map<number, string | null>;
  season: number;
  lang: Lang;
  t: Dict;
}) {
  const params = useSearchParams();
  const digits = params.get('find') ?? '';
  const mode = params.get('mode') === 'filter' ? 'filter' : params.get('mode') === 'highlight' ? 'highlight' : null;
  const matchesDigits = (award: AwardRow) => digits.length > 0 && String(award.teamNumber).includes(digits);

  if (awards.length === 0) {
    return (
      <Panel title={t.event.awards}>
        <EmptyState icon={'\u{1F3C6}'} title={t.empty.noAwardsTitle} hint={t.empty.noAwardsHint} />
      </Panel>
    );
  }

  const awardRows = mode === 'filter' && digits.length > 0 ? awards.filter(matchesDigits) : awards;

  if (awardRows.length === 0) {
    return (
      <Panel title={t.event.awards}>
        <EmptyState icon={'\u{1F3C6}'} title={t.empty.noAwardsTitle} hint={t.empty.noAwardsHint} />
      </Panel>
    );
  }

  const alliance = awardRows
    .filter((award) => allianceRole(award.name, award.series) !== null)
    .sort((a, b) => {
      const roleA = allianceRole(a.name, a.series)!;
      const roleB = allianceRole(b.name, b.series)!;
      // Winners before finalists, captain before the teams they picked.
      const familyA = roleA.code.startsWith('W') ? 0 : 1;
      const familyB = roleB.code.startsWith('W') ? 0 : 1;
      return familyA - familyB || a.series - b.series;
    });

  /**
   * Inspire -- отдельно: он стоит в итогах турнира, а не в общем списке.
   *
   * Это высшая награда FTC и первая строка очереди на следующий этап, так
   * что место ей рядом с альянсами, а не среди прочих судейских наград.
   */
  const inspire = awardRows
    .filter((award) => awardMeta(award.name).label.toLowerCase().startsWith('inspire'))
    .sort((a, b) => a.series - b.series);

  const judged = awardRows
    .filter((award) => allianceRole(award.name, award.series) === null)
    .sort(
      (a, b) =>
        categoryRank(awardMeta(a.name).category) - categoryRank(awardMeta(b.name).category) ||
        awardMeta(a.name).label.localeCompare(awardMeta(b.name).label) ||
        a.series - b.series,
    );

  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {(alliance.length > 0 || inspire.length > 0) && (
        <Panel title={t.eventAwards.tournamentResults} accent="flare" bodyClassName="space-y-2">
          {(['W', 'F'] as const).map((family) => {
            const rows = alliance.filter((award) => allianceRole(award.name, award.series)!.code.startsWith(family));
            if (rows.length === 0) return null;

            const winning = family === 'W';
            return (
              <div
                key={family}
                className={cx(
                  'rounded-xl border p-3',
                  winning ? 'border-crimson/45 bg-crimson/[0.07]' : 'border-hairline bg-panel2/30',
                )}
              >
                <div className="flex items-center gap-2">
                  <span className="text-lg" aria-hidden>
                    {winning ? '\u{1F3C6}' : '\u{1F948}'}
                  </span>
                  <span className={cx('text-[14px] font-bold', winning ? 'text-crimsonText' : 'text-muted')}>
                    {winning ? t.eventAwards.winningAlliance : t.eventAwards.finalistAlliance}
                  </span>
                </div>

                <ul className="mt-2 space-y-1">
                  {rows.map((award) => {
                    const role = allianceRole(award.name, award.series)!;
                    return (
                      <li key={`${award.name}-${award.teamNumber}-${award.series}`}>
                        <LocaleLink
                          href={`/${season}/teams/${award.teamNumber}?tab=awards`}
                          className={cx(
                            'row-link flex items-center gap-2 rounded-lg px-2 py-1.5',
                            mode === 'highlight' && matchesDigits(award) && 'bg-emerald/15',
                          )}
                        >
                          <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />
                          <span className="min-w-0 flex-1">
                            <span className="nums block text-[14px] font-bold text-ink">
                              {award.teamNumber}
                              {names.get(award.teamNumber) && (
                                <span className="ml-2 text-[13.5px] font-semibold text-muted">
                                  {names.get(award.teamNumber)}
                                </span>
                              )}
                            </span>
                            <span className="block truncate text-[13px] text-dim">{role.seat[lang]}</span>
                          </span>
                          <span
                            className={cx(
                              'nums mr-4 shrink-0 rounded px-1.5 py-0.5 text-[12.5px] font-bold',
                              winning ? 'bg-crimson/15 text-crimsonText' : 'bg-panel2 text-dim',
                            )}
                          >
                            {role.code}
                          </span>
                        </LocaleLink>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}

          {/* Inspire -- в итогах турнира, а не только в списке наград.
              На церемонии его называют первым, и по мануалу он первым же
              идёт дальше: оставлять его среди судейских наград, рядом с
              Think и Design, значило прятать главный результат дня. */}
          {inspire.length > 0 && (
            <div className="rounded-xl border border-flare/45 bg-flare/[0.07] p-3">
              <div className="flex items-center gap-2">
                <span className="text-lg" aria-hidden>
                  {'\u{1F947}'}
                </span>
                <span className="text-[14px] font-bold text-flare">
                  {awardMeta(inspire[0].name).label}
                </span>
              </div>

              <ul className="mt-2 space-y-1">
                {inspire.map((award) => (
                  <li key={`${award.name}-${award.teamNumber}-${award.series}`}>
                    <LocaleLink
                      href={`/${season}/teams/${award.teamNumber}?tab=awards`}
                      className={cx(
                        'row-link flex items-center gap-2 rounded-lg px-2 py-1.5',
                        mode === 'highlight' && matchesDigits(award) && 'bg-emerald/15',
                      )}
                    >
                      <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />
                      <span className="min-w-0 flex-1">
                        <span className="nums block text-[14px] font-bold text-ink">
                          {award.teamNumber}
                          {names.get(award.teamNumber) && (
                            <span className="ml-2 text-[13.5px] font-semibold text-muted">
                              {names.get(award.teamNumber)}
                            </span>
                          )}
                        </span>
                        <span className="block text-[12.5px] text-dim">
                          {placementLabel(award.name, award.series)}
                        </span>
                      </span>
                      <span className="nums mr-4 shrink-0 rounded bg-flare/15 px-1.5 py-0.5 text-[12.5px] font-bold text-flare">
                        {award.series}
                      </span>
                    </LocaleLink>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Panel>
      )}

      {judged.length > 0 && (
        <div className="space-y-3 xl:space-y-4">
          {groupAwards(judged).map((group) => (
            <Panel key={group.label} bodyClassName="p-0">
              <details className="group/award">
                <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 transition hover:bg-panel2/50">
                  <span className="text-base" aria-hidden>
                    {group.icon}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-[14px] font-bold text-ink">{group.label}</span>
                  <span className="hidden shrink-0 text-[12.5px] uppercase tracking-wider text-dim sm:inline">
                    {CATEGORY_LABEL[group.category][lang]}
                  </span>
                  {/* Сколько мест внутри -- видно, не раскрывая. */}
                  <span className="nums shrink-0 rounded-full bg-panel2 px-2 py-0.5 text-[12px] font-bold text-muted">
                    {group.rows.length}
                  </span>
                  <span
                    aria-hidden
                    className="shrink-0 text-[13px] text-dim transition group-open/award:rotate-90"
                  >
                    {'\u203A'}
                  </span>
                </summary>

              <ul className="divide-y divide-hairline border-t border-hairline">
                {group.rows.map((award) => {
                  const placement = placementLabel(award.name, award.series);

                  return (
                    <li key={`${award.name}-${award.teamNumber}-${award.series}`}>
                      <LocaleLink
                        href={`/${season}/teams/${award.teamNumber}?tab=awards`}
                        className={cx(
                          'row-link flex items-center gap-2.5 px-3 py-2',
                          mode === 'highlight' && matchesDigits(award) && 'bg-emerald/15',
                        )}
                      >
                        {/* Место кружком, как в итоговой таблице турнира:
                            числа в ряд читаются быстрее, чем подписи. */}
                        <span
                          className={cx(
                            'nums grid h-5 w-5 shrink-0 place-items-center rounded-full text-[12.5px] font-extrabold',
                            award.series <= 1
                              ? 'bg-crimsonDeep text-white'
                              : 'border border-hairline bg-panel2 text-dim',
                          )}
                        >
                          {award.series || 1}
                        </span>

                        <TeamAvatar teamNumber={award.teamNumber} season={season} size={24} />

                        <span className="min-w-0 flex-1">
                          <span className="nums block text-[14px] font-bold text-crimsonText">
                            {award.teamNumber}
                            {names.get(award.teamNumber) && (
                              <span className="ml-2 text-[14px] font-semibold text-ink">
                                {names.get(award.teamNumber)}
                              </span>
                            )}
                          </span>
                          {/* Именные награды вручают человеку, а не команде,
                              и без имени запись теряет то, за что её дали. */}
                          {award.person && (
                            <span className="block truncate text-[13px] text-muted">{award.person}</span>
                          )}
                        </span>

                        {placement && (
                          <span className="nums mr-3 hidden shrink-0 rounded bg-blush/10 px-1.5 py-0.5 text-[12.5px] font-bold text-blush sm:inline">
                            {placement}
                          </span>
                        )}
                      </LocaleLink>
                    </li>
                  );
                })}
              </ul>
              </details>
            </Panel>
          ))}
        </div>
      )}
    </div>
  );
}
