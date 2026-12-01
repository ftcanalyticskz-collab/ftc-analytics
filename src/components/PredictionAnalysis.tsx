'use client';

import type {
  Chemistry,
  ConfidenceBand,
  Impact,
  KeyFactor,
  RiskFactor,
  SimAlliance,
  Simulation,
} from '@/lib/simulator';
import { LocaleLink } from '@/components/LocaleLink';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { cx, fmt, pct } from './ui';

/**
 * Why the simulator says what it says.
 *
 * A percentage is a conclusion; this is the working behind it. Confidence and
 * where it comes from, the factors that actually separate the two alliances,
 * what each side did at its last event, where the expected points come from,
 * what the partners have done together, and -- the part most prediction tools
 * leave out -- what would have to be true for this to be wrong.
 *
 * Everything is read from the simulation. Nothing is phrased in the engine, so
 * the same findings read correctly in either language.
 */

export interface AnalysisLabels {
  title: string;
  confidence: string;
  confidenceNote: string;
  bands: Record<ConfidenceBand, string>;
  factors: string;
  highlights: string;
  lastEvents: string;
  breakdown: string;
  chemistry: string;
  summary: string;
  risks: string;
  headToHead: string;
  impacts: Record<Impact, string>;
  advantage: string;
  factorNames: Record<KeyFactor['key'], string>;
  highlightNames: { oprGap: string; teleopGap: string; topContributor: string; bestAuto: string };
  playedTogether: string;
  noHistory: string;
  placement: string;
  projectedFinal: string;
  avgWinRate: string;
  avgPlacement: string;
  combinedOpr: string;
  riskNames: Record<RiskFactor['key'], string>;
  summaryLead: string;
  summaryEven: string;
  summaryGap: string;
  summaryEvents: string;
  summaryClose: string;
  red: string;
  blue: string;
  auto: string;
  teleop: string;
  endgame: string;
  winChance: string;
  record: string;
  opr: string;
  noData: string;
}

export function PredictionAnalysis({
  result,
  labels,
  season,
  locale,
}: {
  result: Simulation;
  labels: AnalysisLabels;
  season: number;
  locale: string;
}) {
  const { analysis } = result;
  const everyone = [...result.red.teams, ...result.blue.teams];

  return (
    <section className="space-y-4 rounded-xl border border-hairline bg-panel p-4">
      <h3 className="text-[14px] font-bold uppercase tracking-[0.14em] text-ink">{labels.title}</h3>

      {/* 1 -- how much this forecast is worth, and why. */}
      <div>
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <span className="label">{labels.confidence}</span>
          <span className={cx('text-[13.5px] font-bold uppercase tracking-[0.1em]', bandTone(analysis.confidence))}>
            {labels.bands[analysis.confidence]}
          </span>
        </div>
        <div className="mt-1.5 h-2.5 overflow-hidden rounded bg-panel2">
          <div
            className={cx('h-full rounded transition-all duration-700', bandFill(analysis.confidence))}
            style={{ width: `${(analysis.confidenceScore * 100).toFixed(1)}%` }}
          />
        </div>
        <p className="mt-1.5 text-[13px] leading-relaxed text-dim">{labels.confidenceNote}</p>
      </div>

      {/* 2 -- what separates them, biggest first. */}
      {analysis.factors.length > 0 && (
        <div className="border-t border-hairline pt-3">
          <span className="label">{labels.factors}</span>
          <ul className="mt-2 space-y-1.5">
            {analysis.factors.map((factor) => (
              <li
                key={factor.key}
                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-hairline bg-panel2/40 px-2.5 py-1.5"
              >
                <span
                  aria-hidden
                  className={cx(
                    'h-2 w-2 shrink-0 rounded-full',
                    factor.favours === 'red' ? 'bg-allianceRed' : 'bg-allianceBlue',
                  )}
                />
                <span className="min-w-0 flex-1 text-[13.5px] text-ink">{labels.factorNames[factor.key]}</span>
                <span className="nums text-[13.5px] font-bold text-ink">
                  {factor.detail ?? `+${fmt(factor.gap, 1)}`}
                </span>
                <span
                  className={cx(
                    'shrink-0 rounded px-1.5 py-0.5 text-[12.5px] font-bold uppercase tracking-[0.08em]',
                    factor.favours === 'red'
                      ? 'bg-allianceRed/15 text-allianceRed'
                      : 'bg-allianceBlue/15 text-allianceBlue',
                  )}
                >
                  {labels.impacts[factor.impact]} {factor.favours === 'red' ? labels.red : labels.blue}{' '}
                  {labels.advantage}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* 3 -- the standout numbers as cards. */}
      {analysis.highlights.length > 0 && (
        <div className="border-t border-hairline pt-3">
          <span className="label">{labels.highlights}</span>
          <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
            {analysis.highlights.map((highlight) => {
              const isTeam = highlight.key === 'topContributor' || highlight.key === 'bestAuto';

              return (
                <div
                  key={highlight.key}
                  className={cx(
                    'rounded-lg border p-2',
                    highlight.favours === 'red'
                      ? 'border-allianceRed/40 bg-allianceRed/5'
                      : 'border-allianceBlue/40 bg-allianceBlue/5',
                  )}
                >
                  <span className="block text-[12.5px] uppercase tracking-[0.1em] text-dim">
                    {labels.highlightNames[highlight.key]}
                  </span>
                  <span className="nums mt-1 block text-[15px] font-bold text-ink">
                    {isTeam ? (
                      <LocaleLink
                        href={`/${season}/teams/${highlight.value}`}
                        className="transition hover:text-crimsonText"
                      >
                        {highlight.value}
                      </LocaleLink>
                    ) : (
                      `+${fmt(highlight.value, 1)}`
                    )}
                  </span>
                  {isTeam && highlight.label && (
                    <span className="block truncate text-[13px] text-muted">{highlight.label}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 4 -- where the expected points come from. */}
      <div className="border-t border-hairline pt-3">
        <span className="label">{labels.breakdown}</span>
        <table className="mt-2 w-full text-left text-[13.5px]">
          <thead className="text-dim">
            <tr>
              <th className="py-1 pr-2 font-semibold" />
              <th className="px-2 py-1 text-right font-semibold text-allianceRed">{labels.red}</th>
              <th className="px-2 py-1 text-right font-semibold text-allianceBlue">{labels.blue}</th>
            </tr>
          </thead>
          <tbody className="nums divide-y divide-hairline">
            <Row label={labels.auto} red={result.red.auto} blue={result.blue.auto} />
            <Row label={labels.teleop} red={result.red.teleop} blue={result.blue.teleop} />
            <Row label={labels.endgame} red={result.red.endgame} blue={result.blue.endgame} />
            <Row label={labels.projectedFinal} red={result.red.expected} blue={result.blue.expected} strong />
          </tbody>
        </table>
      </div>

      {/* 5 -- the two alliances side by side. */}
      <div className="grid grid-cols-2 gap-2 border-t border-hairline pt-3">
        <Compare alliance="red" label={labels.red} side={result.red} labels={labels} locale={locale} />
        <Compare alliance="blue" label={labels.blue} side={result.blue} labels={labels} locale={locale} />
      </div>

      {/* 6 -- each team's most recent event, which is the plainest evidence. */}
      <div className="border-t border-hairline pt-3">
        <span className="label">{labels.lastEvents}</span>
        <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
          {everyone.map((team) => (
            <div key={team.number} className="rounded-lg border border-hairline bg-panel2/40 p-2">
              <div className="flex items-center gap-2">
                <TeamAvatar teamNumber={team.number} season={season} size={24} />
                {countryCode(team.country) && (
                  <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
                )}
                <LocaleLink
                  href={`/${season}/teams/${team.number}`}
                  className="nums min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink transition hover:text-crimsonText"
                >
                  {team.number}
                  <span className="ml-2 text-[13px] font-normal text-muted">{team.name ?? ''}</span>
                </LocaleLink>
              </div>

              {team.lastEvent ? (
                <>
                  <p className="mt-1 truncate text-[13px] text-dim">
                    {team.lastEvent.name ?? team.lastEvent.code}
                  </p>
                  <div className="nums mt-1 flex flex-wrap gap-x-4 gap-y-0.5 text-[13px]">
                    <span className="text-muted">
                      {labels.placement}{' '}
                      <span className="font-bold text-ink">
                        {team.lastEvent.rank ? `#${team.lastEvent.rank}` : labels.noData}
                      </span>
                    </span>
                    <span className="text-muted">
                      {labels.opr}{' '}
                      <span className="font-bold text-ink">
                        {team.lastEvent.opr === null ? labels.noData : fmt(team.lastEvent.opr, 0)}
                      </span>
                    </span>
                    <span className="text-muted">
                      {labels.record}{' '}
                      <span className="font-bold text-ink">
                        {team.lastEvent.wins}-{team.lastEvent.losses}-{team.lastEvent.ties}
                      </span>
                    </span>
                  </div>
                </>
              ) : (
                <p className="mt-1 text-[13px] text-dim">{labels.noData}</p>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 7 -- what the partners have done together, where they have. */}
      {analysis.chemistry.length > 0 && (
        <div className="border-t border-hairline pt-3">
          <span className="label">{labels.chemistry}</span>
          <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {analysis.chemistry.map((entry) => (
              <ChemistryCard key={entry.teams.join('-')} entry={entry} labels={labels} season={season} />
            ))}
          </div>
        </div>
      )}

      {/* 8 -- the whole thing in prose. */}
      <div className="border-t border-hairline pt-3">
        <span className="label">{labels.summary}</span>
        <p className="mt-1 text-[13.5px] leading-relaxed text-ink">{summarise(result, labels)}</p>
      </div>

      {/* 9 -- and what could make it wrong. */}
      {analysis.risks.length > 0 && (
        <div className="border-t border-hairline pt-3">
          <span className="label">{labels.risks}</span>
          <ul className="mt-1.5 space-y-1">
            {analysis.risks.map((risk) => (
              <li key={risk.key} className="flex gap-2 text-[13px] leading-relaxed text-muted">
                <span aria-hidden className="text-flare">
                  ⚠
                </span>
                <span>{labels.riskNames[risk.key].replace('{value}', String(risk.value ?? ''))}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Row({
  label,
  red,
  blue,
  strong,
}: {
  label: string;
  red: number | null;
  blue: number | null;
  strong?: boolean;
}) {
  return (
    <tr>
      <td className="py-1 pr-2 text-muted">{label}</td>
      <td className={cx('px-2 py-1 text-right', strong ? 'font-bold text-allianceRed' : 'text-ink')}>
        {fmt(red, 0)}
      </td>
      <td className={cx('px-2 py-1 text-right', strong ? 'font-bold text-allianceBlue' : 'text-ink')}>
        {fmt(blue, 0)}
      </td>
    </tr>
  );
}

function Compare({
  alliance,
  label,
  side,
  labels,
  locale,
}: {
  alliance: 'red' | 'blue';
  label: string;
  side: SimAlliance;
  labels: AnalysisLabels;
  locale: string;
}) {
  const rates = side.teams.map((team) => team.winRate).filter((value): value is number => value !== null);
  const places = side.teams
    .map((team) => team.lastEvent?.rank ?? null)
    .filter((value): value is number => value !== null);

  const winRate = rates.length > 0 ? rates.reduce((sum, value) => sum + value, 0) / rates.length : null;
  const placement = places.length > 0 ? places.reduce((sum, value) => sum + value, 0) / places.length : null;

  return (
    <div
      className={cx(
        'rounded-lg border p-2',
        alliance === 'red' ? 'border-allianceRed/40 bg-allianceRed/5' : 'border-allianceBlue/40 bg-allianceBlue/5',
      )}
    >
      <span className={cx('label', alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>{label}</span>
      <dl className="nums mt-1 space-y-0.5 text-[13px]">
        <Line term={labels.combinedOpr} value={fmt(side.opr, 1)} />
        <Line term={labels.avgWinRate} value={winRate === null ? labels.noData : pct(winRate, 0)} />
        <Line
          term={labels.avgPlacement}
          value={placement === null ? labels.noData : `#${placement.toLocaleString(locale, { maximumFractionDigits: 1 })}`}
        />
      </dl>
    </div>
  );
}

function Line({ term, value }: { term: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-2">
      <dt className="text-dim">{term}</dt>
      <dd className="font-bold text-ink">{value}</dd>
    </div>
  );
}

function ChemistryCard({
  entry,
  labels,
  season,
}: {
  entry: Chemistry;
  labels: AnalysisLabels;
  season: number;
}) {
  return (
    <div
      className={cx(
        'rounded-lg border p-2',
        entry.alliance === 'red'
          ? 'border-allianceRed/40 bg-allianceRed/5'
          : 'border-allianceBlue/40 bg-allianceBlue/5',
      )}
    >
      <span className="nums text-[13.5px] font-bold text-ink">
        {entry.teams.map((team, index) => (
          <span key={team}>
            {index > 0 && <span className="text-dim"> + </span>}
            <LocaleLink href={`/${season}/teams/${team}`} className="transition hover:text-crimsonText">
              {team}
            </LocaleLink>
          </span>
        ))}
      </span>

      {entry.together === 0 ? (
        <p className="mt-1 text-[13px] text-dim">{labels.noHistory}</p>
      ) : (
        <dl className="nums mt-1 space-y-0.5 text-[13px]">
          <Line term={labels.playedTogether} value={String(entry.together)} />
          <Line term={labels.winChance} value={entry.winRate === null ? labels.noData : pct(entry.winRate, 0)} />
          <Line
            term={labels.opr}
            value={entry.averageScore === null ? labels.noData : fmt(entry.averageScore, 0)}
          />
        </dl>
      )}
    </div>
  );
}

/** The findings as a paragraph, built only from what the analysis measured. */
function summarise(result: Simulation, labels: AnalysisLabels): string {
  if (result.favoured === 'even') return labels.summaryEven;

  const side = result.favoured === 'red' ? result.red : result.blue;
  const other = result.favoured === 'red' ? result.blue : result.red;
  const name = result.favoured === 'red' ? labels.red : labels.blue;

  const parts = [labels.summaryLead.replace('{alliance}', name)];

  parts.push(
    labels.summaryGap
      .replace('{gap}', fmt(Math.abs(side.opr - other.opr), 1) ?? '')
      .replace('{teleop}', fmt(Math.abs(side.teleop - other.teleop), 1) ?? ''),
  );

  const placeOf = (alliance: SimAlliance) => {
    const places = alliance.teams
      .map((team) => team.lastEvent?.rank ?? null)
      .filter((value): value is number => value !== null);
    return places.length > 0 ? places.reduce((sum, value) => sum + value, 0) / places.length : null;
  };

  const mine = placeOf(side);
  const theirs = placeOf(other);
  if (mine !== null && theirs !== null) {
    parts.push(
      labels.summaryEvents
        .replace('{place}', String(Math.round(mine)))
        .replace('{other}', String(Math.round(theirs))),
    );
  }

  if (result.analysis.risks.some((risk) => risk.key === 'closeCall')) parts.push(labels.summaryClose);

  return parts.join(' ');
}

function bandTone(band: ConfidenceBand): string {
  if (band === 'veryHigh' || band === 'high') return 'text-emerald';
  if (band === 'medium') return 'text-flare';
  if (band === 'low') return 'text-scarlet';
  return 'text-magma';
}

function bandFill(band: ConfidenceBand): string {
  if (band === 'veryHigh' || band === 'high') return 'bg-emerald';
  if (band === 'medium') return 'bg-flare';
  if (band === 'low') return 'bg-scarlet';
  return 'bg-magma';
}
