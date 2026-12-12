'use client';

import { useMemo, useRef, useState } from 'react';
import { LocaleLink } from './LocaleLink';
import { TeamAvatar } from './TeamAvatar';
import type { EventTeamRow } from '@/lib/event';
import type { AllianceSelectionRow } from '@/lib/types';
import { rankAlliancePicks } from '@/lib/alliancePicks';
import { fill } from '@/lib/i18n';
import { Badge, Empty, cx, fmt, recordText } from './ui';

export interface PickAdvisorLabels {
  intro: string;
  pickYourTeam: string;
  placeholder: string;
  team: string;
  auto: string;
  tele: string;
  record: string;
  rank: string;
  noTeams: string;
  carried: string;
  underrated: string;
  selectionDone: string;
}

/**
 * "You made it to playoffs -- now who do you pick?"
 *
 * The question at alliance selection is not "who has the best OPR" (the
 * rankings tab already answers that) but "who is the best fit for *my*
 * alliance", which means someone not yet taken, and ideally strong exactly
 * where the asking team is not. One dropdown for "which team am I", because
 * that is the one thing this page cannot know on its own.
 */
export function AlliancePickAdvisor({
  teams,
  alliances,
  season,
  t,
}: {
  teams: EventTeamRow[];
  alliances: AllianceSelectionRow[];
  season: number;
  t: PickAdvisorLabels;
}) {
  const [yourTeam, setYourTeam] = useState<number | null>(null);
  const pickerRef = useRef<HTMLDetailsElement>(null);
  const you = teams.find((team) => team.teamNumber === yourTeam) ?? null;

  /**
   * "Who should I pick" stops making sense the moment the asking team is
   * already locked into an alliance -- seen live where selection for this
   * event was long over (the bracket was already mid-playoff) and the tool
   * kept confidently suggesting picks anyway, as if nothing had happened.
   */
  const yourAlliance = useMemo(
    () =>
      yourTeam === null
        ? null
        : (alliances.find(
            (alliance) => alliance.captain === yourTeam || alliance.backup === yourTeam || alliance.picks.includes(yourTeam),
          ) ?? null),
    [alliances, yourTeam],
  );

  const candidates = useMemo(
    () => (yourTeam !== null && !yourAlliance ? rankAlliancePicks(teams, yourTeam, alliances) : []),
    [teams, yourTeam, alliances, yourAlliance],
  );

  const roster = useMemo(() => [...teams].sort((a, b) => a.teamNumber - b.teamNumber), [teams]);

  if (roster.length < 2) return <Empty>{t.noTeams}</Empty>;

  return (
    <div className="min-w-0">
      <p className="mb-3 text-[13px] text-muted">{t.intro}</p>

      <div className="mb-4 block max-w-xs">
        <span className="label mb-1 block">{t.pickYourTeam}</span>
        {/* A native <select> can't put a team's avatar next to its name --
            this opens the same list as a plain scrollable panel instead. */}
        <details ref={pickerRef} className="group relative">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-lg border border-hairline bg-panel2 px-3 py-2 text-[14px] text-ink marker:content-none">
            {you ? (
              <>
                <TeamAvatar teamNumber={you.teamNumber} season={season} size={20} />
                <span className="truncate">
                  {you.teamNumber} {you.name ?? ''}
                </span>
              </>
            ) : (
              <span className="text-muted">{t.placeholder}</span>
            )}
          </summary>
          <div className="scroll-thin absolute z-20 mt-1 max-h-72 w-full overflow-auto rounded-lg border border-hairline bg-panel2 shadow-lg">
            {roster.map((team) => (
              <button
                key={team.teamNumber}
                type="button"
                onClick={() => {
                  setYourTeam(team.teamNumber);
                  if (pickerRef.current) pickerRef.current.open = false;
                }}
                className={cx(
                  'flex w-full items-center gap-2 px-3 py-1.5 text-left text-[13.5px] transition hover:bg-panel',
                  team.teamNumber === yourTeam ? 'bg-panel text-ink' : 'text-muted',
                )}
              >
                <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
                <span className="truncate">
                  {team.teamNumber} {team.name ?? ''}
                </span>
              </button>
            ))}
          </div>
        </details>
      </div>

      {yourTeam !== null && yourAlliance && (
        <Empty>
          {fill(t.selectionDone, {
            team: `${yourTeam} ${you?.name ?? ''}`.trim(),
            partners: [yourAlliance.captain, yourAlliance.backup, ...yourAlliance.picks]
              .filter((teamNumber): teamNumber is number => teamNumber !== null && teamNumber !== yourTeam)
              .map((teamNumber) => `${teamNumber} ${teams.find((team) => team.teamNumber === teamNumber)?.name ?? ''}`.trim())
              .join(', '),
          })}
        </Empty>
      )}

      {yourTeam !== null && !yourAlliance && (
        <div className="scroll-thin overflow-auto">
          <table className="w-full table-fixed text-left text-[12.5px] sm:table-auto sm:text-[13.5px]">
            <thead className="sticky top-0 z-10 bg-panel2 text-dim">
              <tr>
                <th className="px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2">{t.rank}</th>
                <th className="px-1.5 py-1.5 font-semibold sm:px-3 sm:py-2">{t.team}</th>
                <th className="w-14 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">OPR</th>
                <th className="hidden w-14 px-1.5 py-1.5 text-right font-semibold sm:table-cell sm:px-3 sm:py-2">
                  {t.auto}
                </th>
                <th className="hidden w-14 px-1.5 py-1.5 text-right font-semibold sm:table-cell sm:px-3 sm:py-2">
                  {t.tele}
                </th>
                <th className="w-16 px-1.5 py-1.5 text-right font-semibold sm:w-auto sm:px-3 sm:py-2">
                  {t.record}
                </th>
              </tr>
            </thead>
            <tbody className="nums divide-y divide-hairline">
              {candidates.map((candidate, index) => (
                <tr key={candidate.teamNumber} className="transition-colors hover:bg-panel2">
                  <td className="px-1.5 py-1.5 font-semibold text-dim sm:px-3 sm:py-2">{index + 1}</td>
                  <td className="px-1.5 py-1.5 sm:px-3 sm:py-2">
                    <LocaleLink
                      href={`/${season}/teams/${candidate.teamNumber}`}
                      className="flex min-w-0 items-center gap-1.5 font-semibold text-ink transition hover:text-crimsonText sm:gap-2"
                    >
                      <TeamAvatar teamNumber={candidate.teamNumber} season={season} size={20} />
                      <span className="truncate">
                        {candidate.teamNumber} {candidate.name ?? ''}
                      </span>
                      {candidate.fit && (
                        <Badge tone={candidate.fit === 'auto' ? 'cyan' : 'flare'}>
                          {candidate.fit === 'auto' ? t.auto : t.tele}
                        </Badge>
                      )}
                      {candidate.recordNote && (
                        <Badge
                          tone={candidate.recordNote === 'carried' ? 'scarlet' : 'plasma'}
                          title={candidate.recordNote === 'carried' ? t.carried : t.underrated}
                        >
                          {candidate.recordNote === 'carried' ? '↓' : '↑'}
                        </Badge>
                      )}
                    </LocaleLink>
                  </td>
                  <td className={cx('px-1.5 py-1.5 text-right font-semibold sm:px-3 sm:py-2', 'text-ink')}>
                    {fmt(candidate.opr, 1)}
                  </td>
                  <td className="hidden px-1.5 py-1.5 text-right sm:table-cell sm:px-3 sm:py-2">
                    {fmt(candidate.autoOpr, 1)}
                  </td>
                  <td className="hidden px-1.5 py-1.5 text-right sm:table-cell sm:px-3 sm:py-2">
                    {fmt(candidate.teleOpr, 1)}
                  </td>
                  <td className="px-1.5 py-1.5 text-right text-muted sm:px-3 sm:py-2">
                    {recordText(candidate.record)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
