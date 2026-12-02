'use client';

import { LocaleLink } from '@/components/LocaleLink';
import { SearchIcon, SearchWrap, searchFieldClass } from './SearchField';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { SimAlliance, SimReason, Simulation } from '@/lib/simulator';
import {
  clearPast,
  parseTeamList,
  readPast,
  readRecentTeams,
  rememberPast,
  rememberTeam,
  type SimPast,
  type SimTeam,
} from '@/lib/simMemory';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { PredictionAnalysis, type AnalysisLabels } from './PredictionAnalysis';
import { Empty, Panel, cx, fmt, pct } from './ui';

/**
 * Four teams, chosen by hand, and what the season says about that pairing.
 *
 * The rest of this page answers "what happens in the matches that exist"; this
 * answers "what if these four met", which is the question asked at an alliance
 * selection. Every row is a measured season figure for the chosen teams, and
 * the sentence underneath names the differences that produced the number --
 * never a percentage on its own.
 */

export interface SimulatorLabels {
  title: string;
  intro: string;
  red: string;
  blue: string;
  pick: string;
  slot: string;
  clear: string;
  run: string;
  needTeams: string;
  failed: string;
  loading: string;
  range: string;
  comparison: string;
  explanation: string;
  favoured: string;
  even: string;
  because: string;
  spreadNote: string;
  method: string;
  methodCalibration: string;
  lastEvent: string;
  atEvent: string;
  recent: string;
  favourites: string;
  noFavourites: string;
  history: string;
  historyEmpty: string;
  historyOpen: string;
  historyClear: string;
  share: string;
  shared: string;
  winChance: string;
  expected: string;
  rows: { opr: string; auto: string; teleop: string; endgame: string; form: string; schedule: string };
  reasons: Record<SimReason['key'], string>;
  /** The full analysis card that replaced the single-sentence "why". */
  analysis: AnalysisLabels;
}

/** Same shape as a remembered team, so one can be dropped into a seat. */
type TeamHit = SimTeam;

export function AllianceSimulator({
  season,
  labels,
  locale,
  eventTeams = [],
  eventName,
}: {
  season: number;
  labels: SimulatorLabels;
  locale: string;
  /**
   * The teams at the event the page is showing.
   *
   * The question this panel answers is usually about the event already open
   * above it -- which of these eight could beat which -- and typing eight
   * numbers to ask it is work the page could have saved.
   */
  eventTeams?: SimTeam[];
  eventName?: string | null;
}) {
  const [red, setRed] = useState<(TeamHit | null)[]>([null, null]);
  const [blue, setBlue] = useState<(TeamHit | null)[]>([null, null]);
  const [result, setResult] = useState<Simulation | null>(null);
  const [state, setState] = useState<'idle' | 'busy' | 'failed'>('idle');

  /**
   * What a seat can be filled from besides typing: the teams this browser has
   * put in a seat before, and the teams this session follows.
   *
   * Both are read after mounting rather than during render. The recent list
   * lives in localStorage, which the server cannot see, so reading it while
   * rendering would produce different markup on the two sides and break
   * hydration.
   */
  const [recent, setRecent] = useState<SimTeam[]>([]);
  const [favourites, setFavourites] = useState<SimTeam[]>([]);
  const [past, setPast] = useState<SimPast[]>([]);
  const [showPast, setShowPast] = useState(false);

  useEffect(() => {
    setRecent(readRecentTeams());
    setPast(readPast());
  }, []);

  /**
   * The followed teams, with their names.
   *
   * The watchlist stores numbers only, and a seat showing a bare number is
   * worse than no shortcut at all -- the point of a favourite is recognising
   * it. Each number is looked up once on mount; the lookups are cached on the
   * server, so this is one round of small requests per visit.
   */
  useEffect(() => {
    let cancelled = false;

    fetch('/api/watchlist')
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then(async (data: { teams?: number[] }) => {
        const numbers = (data.teams ?? []).filter((team) => Number.isInteger(team));
        if (numbers.length === 0) return [];

        return Promise.all(
          numbers.map(async (number) => {
            const found = await fetch(`/api/search?q=${number}&season=${season}`)
              .then((response) => (response.ok ? response.json() : null))
              .then((hits: { teams?: SimTeam[] } | null) =>
                hits?.teams?.find((team) => team.number === number),
              )
              .catch(() => undefined);

            return found ?? { number, name: null, country: null };
          }),
        );
      })
      .then((teams) => {
        if (!cancelled) setFavourites(teams ?? []);
      })
      .catch(() => {
        // Nobody needs to be told that a shortcut list is unavailable.
      });

    return () => {
      cancelled = true;
    };
  }, [season]);

  /**
   * A shared pairing, read once from `?red=1,2&blue=3,4` on the URL a
   * teammate sent.
   *
   * Only numbers travel in the link; names come back from the same search
   * endpoint the favourites lookup above already uses, so a shared link still
   * reads as team names rather than bare numbers once it loads.
   */
  const searchParams = useSearchParams();
  useEffect(() => {
    const redShared = parseTeamList(searchParams.get('red'));
    const blueShared = parseTeamList(searchParams.get('blue'));
    if (redShared.length === 0 && blueShared.length === 0) return;

    let cancelled = false;

    Promise.all(
      [...redShared, ...blueShared].map((number) =>
        fetch(`/api/search?q=${number}&season=${season}`)
          .then((response) => (response.ok ? response.json() : null))
          .then((hits: { teams?: SimTeam[] } | null) => hits?.teams?.find((team) => team.number === number))
          .then((found) => found ?? { number, name: null, country: null })
          .catch(() => ({ number, name: null, country: null }) as SimTeam),
      ),
    ).then((teams) => {
      if (cancelled) return;
      const byNumber = new Map(teams.map((team) => [team.number, team]));
      const seats = (numbers: number[]) => [0, 1].map((index) => (numbers[index] !== undefined ? (byNumber.get(numbers[index]) ?? null) : null));
      if (redShared.length > 0) setRed(seats(redShared));
      if (blueShared.length > 0) setBlue(seats(blueShared));
    });

    return () => {
      cancelled = true;
    };
    // Read once, from the link that opened the page -- not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const redNumbers = red.filter(Boolean).map((team) => team!.number);
  const blueNumbers = blue.filter(Boolean).map((team) => team!.number);
  const ready = redNumbers.length > 0 && blueNumbers.length > 0;

  // Re-run whenever the four slots change, so the answer follows the choice.
  useEffect(() => {
    if (!ready) {
      setResult(null);
      setState('idle');
      return;
    }

    let cancelled = false;
    setState('busy');

    const params = new URLSearchParams({
      season: String(season),
      red: redNumbers.join(','),
      blue: blueNumbers.join(','),
    });

    fetch(`/api/simulate?${params.toString()}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then((data: Simulation) => {
        if (cancelled) return;
        setResult(data);
        setState('idle');

        // Kept with the names the answer came back with, so the history reads
        // as teams rather than as four numbers.
        setPast(
          rememberPast({
            at: Math.round(Date.now() / 1000),
            season,
            red: data.red.teams.map(strip),
            blue: data.blue.teams.map(strip),
            redWin: data.red.win,
            blueWin: data.blue.win,
            expectedRed: data.red.expected,
            expectedBlue: data.blue.expected,
          }),
        );
      })
      .catch(() => {
        if (cancelled) return;
        setResult(null);
        setState('failed');
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [season, redNumbers.join(','), blueNumbers.join(','), ready]);

  function setSlot(side: 'red' | 'blue', index: number, team: TeamHit | null) {
    const update = (list: (TeamHit | null)[]) => list.map((entry, position) => (position === index ? team : entry));
    if (side === 'red') setRed(update);
    else setBlue(update);

    if (team) setRecent(rememberTeam(team));
  }

  /**
   * Посадить команду в первое свободное место: сначала красные, потом синие.
   *
   * Список участников под альянсами -- это замена набору номера, а не выбор
   * места: место в альянсе почти всегда безразлично, а если нет -- команду
   * можно снять и поставить в нужную строку руками.
   */
  function seat(team: SimTeam) {
    const redFree = red.findIndex((entry) => entry === null);
    if (redFree >= 0) {
      setSlot('red', redFree, team);
      return;
    }

    const blueFree = blue.findIndex((entry) => entry === null);
    if (blueFree >= 0) setSlot('blue', blueFree, team);
  }

  /** Put a past pairing back in the seats, padded out to two a side. */
  function reopen(entry: SimPast) {
    const seats = (teams: SimTeam[]) => [teams[0] ?? null, teams[1] ?? null];
    setRed(seats(entry.red));
    setBlue(seats(entry.blue));
    setShowPast(false);
  }

  return (
    <Panel title={labels.title} bodyClassName="space-y-2.5 sm:space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="line-clamp-2 min-w-0 flex-1 text-[13px] leading-relaxed text-muted sm:line-clamp-none sm:text-[13.5px]">
          {labels.intro}
        </p>

        <div className="flex shrink-0 items-center gap-1.5">
          {/* Only worth offering once there is a pairing to send -- an empty
              link would just ask the other end to fill in what this one has. */}
          {ready && (
            <ShareLink
              red={redNumbers}
              blue={blueNumbers}
              label={labels.share}
              done={labels.shared}
            />
          )}

          {/* The history is a button rather than a list: it is worth having, and
              it is not worth the space it would take open by default. */}
          <button
            type="button"
            onClick={() => setShowPast((open) => !open)}
            aria-expanded={showPast}
            className={cx(
              'shrink-0 rounded-lg border px-2.5 py-1.5 text-[13px] font-bold uppercase tracking-[0.08em] transition',
              showPast
                ? 'border-crimson bg-crimsonDeep text-white'
                : 'border-hairline text-muted hover:border-crimson/50 hover:text-crimsonText',
            )}
          >
            {labels.history}
            {past.length > 0 && <span className="nums ml-1.5 opacity-70">{past.length}</span>}
          </button>
        </div>
      </div>

      {showPast && (
        <PastList past={past} season={season} labels={labels} locale={locale} onReopen={reopen} onClear={() => setPast(clearPast())} />
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-3">
        <SlotGroup
          label={labels.red}
          alliance="red"
          teams={red}
          season={season}
          labels={labels}
          eventTeams={eventTeams}
          eventName={eventName}
          recent={recent}
          favourites={favourites}
          onPick={(index, team) => setSlot('red', index, team)}
        />
        <SlotGroup
          label={labels.blue}
          alliance="blue"
          teams={blue}
          season={season}
          labels={labels}
          eventTeams={eventTeams}
          eventName={eventName}
          recent={recent}
          favourites={favourites}
          onPick={(index, team) => setSlot('blue', index, team)}
        />
      </div>

      {/* Участники турнира -- на виду, а не только в подсказках поля.
          Прокручивается: на турнире их бывает за полсотни. */}
      {eventTeams.length > 0 && (red.some((entry) => !entry) || blue.some((entry) => !entry)) && (
        <div>
          <p className="label mb-1.5">{labels.atEvent.replace('{event}', eventName ?? '')}</p>
          <div className="thin-scroll max-h-[17rem] overflow-y-auto overscroll-contain rounded-lg border border-hairline bg-panel2/40 p-1.5 sm:max-h-[21rem]">
            <ul className="flex flex-wrap gap-1.5">
              {eventTeams
                .filter(
                  (team) =>
                    ![...red, ...blue].some((entry) => entry !== null && entry.number === team.number),
                )
                .map((team) => (
                  <li key={team.number}>
                    <button
                      type="button"
                      onClick={() => seat(team)}
                      className="flex items-center gap-1.5 rounded-lg border border-hairline bg-panel py-1 pl-1.5 pr-2 text-[13px] transition hover:border-crimson/50 hover:text-crimsonText"
                    >
                      <TeamAvatar teamNumber={team.number} season={season} size={20} />
                      <span className="nums font-bold text-ink">{team.number}</span>
                      <span className="max-w-[7rem] truncate text-muted">{team.name}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </div>
        </div>
      )}

      {!ready ? (
        <Empty>{labels.needTeams}</Empty>
      ) : state === 'failed' ? (
        <p className="py-4 text-center text-[13.5px] text-magma">{labels.failed}</p>
      ) : !result ? (
        <p className="py-4 text-center text-[13.5px] text-dim">{labels.loading}</p>
      ) : (
        <Result result={result} labels={labels} season={season} locale={locale} />
      )}
    </Panel>
  );
}

function Result({
  result,
  labels,
  season,
  locale,
}: {
  result: Simulation;
  labels: SimulatorLabels;
  season: number;
  locale: string;
}) {
  const rows: { key: keyof SimulatorLabels['rows']; red: number | null; blue: number | null }[] = [
    { key: 'opr', red: result.red.opr, blue: result.blue.opr },
    { key: 'auto', red: result.red.auto, blue: result.blue.auto },
    { key: 'teleop', red: result.red.teleop, blue: result.blue.teleop },
    { key: 'endgame', red: result.red.endgame, blue: result.blue.endgame },
    { key: 'form', red: result.red.form, blue: result.blue.form },
    { key: 'schedule', red: result.red.schedule, blue: result.blue.schedule },
  ];

  return (
    <div className="space-y-4">
      {/* Win probability, and the expected score each side brings to it. */}
      <div className="grid grid-cols-2 gap-2">
        <Side alliance="red" label={labels.red} side={result.red} labels={labels} />
        <Side alliance="blue" label={labels.blue} side={result.blue} labels={labels} />
      </div>

      <div className="flex h-2.5 overflow-hidden rounded bg-panel2">
        <span className="bg-allianceRed/70" style={{ width: `${(result.red.win * 100).toFixed(1)}%` }} />
        <span className="bg-allianceBlue/70" style={{ width: `${(result.blue.win * 100).toFixed(1)}%` }} />
      </div>

      <p className="nums text-[13px] text-dim">
        {labels.spreadNote
          .replace('{spread}', String(Math.round(result.spread)))
          .replace('{count}', String(result.sample))}
      </p>

      {/* Откуда взялся процент -- теми же числами, что стоят выше. */}
      <p className="text-[13px] leading-relaxed text-dim">
        {labels.method
          .replace('{margin}', String(Math.abs(Math.round(result.red.expected - result.blue.expected))))
          .replace('{spread}', String(Math.round(result.spread)))}{' '}
        <span className="text-faint">{labels.methodCalibration}</span>
      </p>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div>
          <span className="label">{labels.comparison}</span>
          <div className="mt-2 space-y-2">
            {rows.map((row) => (
              <Compare
                key={row.key}
                label={labels.rows[row.key]}
                red={row.red}
                blue={row.blue}
              />
            ))}
          </div>
        </div>

        <Radar result={result} labels={labels} />
      </div>

      {/* The working behind the number: confidence, factors, last events,
          chemistry, the summary and what could still go the other way. */}
      <PredictionAnalysis result={result} labels={labels.analysis} season={season} locale={locale} />

      <div className="grid grid-cols-1 gap-2 border-t border-hairline pt-3 sm:grid-cols-2">
        {[...result.red.teams, ...result.blue.teams].map((team) => (
          <div key={team.number} className="flex items-center gap-2 text-[13px] text-dim">
            <TeamAvatar teamNumber={team.number} season={season} size={20} />
            {countryCode(team.country) && (
              <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
            )}
            <LocaleLink
              href={`/${season}/teams/${team.number}`}
              className="nums min-w-0 flex-1 truncate font-bold text-ink transition hover:text-crimsonText"
            >
              {team.number}
              <span className="ml-2 font-normal text-dim">{team.name ?? ''}</span>
            </LocaleLink>
            {team.lastEvent && (
              <span className="nums shrink-0">
                {labels.lastEvent}: {team.lastEvent.rank ? `#${team.lastEvent.rank}` : '--'} ·{' '}
                {team.lastEvent.wins}-{team.lastEvent.losses}-{team.lastEvent.ties}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Side({
  alliance,
  label,
  side,
  labels,
}: {
  alliance: 'red' | 'blue';
  label: string;
  side: SimAlliance;
  labels: SimulatorLabels;
}) {
  const ahead = side.win >= 0.5;

  return (
    <div
      className={cx(
        'rounded-lg border p-2.5',
        alliance === 'red'
          ? ahead
            ? 'border-allianceRed/70 bg-allianceRed/15'
            : 'border-hairline bg-panel2/40'
          : ahead
            ? 'border-allianceBlue/70 bg-allianceBlue/15'
            : 'border-hairline bg-panel2/40',
      )}
    >
      <span className={cx('label', alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>{label}</span>
      <div className="nums mt-1 text-2xl font-bold text-ink">{pct(side.win, 0)}</div>
      <div className="nums text-[13px] text-muted">
        {labels.expected} {fmt(side.expected, 0)}
      </div>
      <div className="nums text-[13px] text-dim">
        {labels.range} {fmt(side.low, 0)}–{fmt(side.high, 0)}
      </div>
    </div>
  );
}

/** One row of the comparison: two bars meeting in the middle. */
function Compare({ label, red, blue }: { label: string; red: number | null; blue: number | null }) {
  const peak = Math.max(red ?? 0, blue ?? 0, 1);
  const redShare = ((red ?? 0) / peak) * 100;
  const blueShare = ((blue ?? 0) / peak) * 100;

  return (
    <div>
      <div className="nums flex items-baseline justify-between text-[13px]">
        <span className={cx('font-bold', (red ?? 0) >= (blue ?? 0) ? 'text-allianceRed' : 'text-muted')}>
          {fmt(red, 1)}
        </span>
        <span className="text-dim">{label}</span>
        <span className={cx('font-bold', (blue ?? 0) > (red ?? 0) ? 'text-allianceBlue' : 'text-muted')}>
          {fmt(blue, 1)}
        </span>
      </div>
      <div className="mt-1 flex items-center gap-1">
        <span className="flex h-2 flex-1 justify-end overflow-hidden rounded-l bg-panel2">
          <span className="bg-allianceRed/70" style={{ width: `${redShare.toFixed(1)}%` }} />
        </span>
        <span className="flex h-2 flex-1 overflow-hidden rounded-r bg-panel2">
          <span className="bg-allianceBlue/70" style={{ width: `${blueShare.toFixed(1)}%` }} />
        </span>
      </div>
    </div>
  );
}

/**
 * The same figures as a shape.
 *
 * Each axis is scaled to the larger of the two alliances on that axis, so the
 * chart compares the two sides rather than implying an absolute scale.
 */
function Radar({ result, labels }: { result: Simulation; labels: SimulatorLabels }) {
  const axes: { key: keyof SimulatorLabels['rows']; red: number | null; blue: number | null }[] = [
    { key: 'opr', red: result.red.opr, blue: result.blue.opr },
    { key: 'auto', red: result.red.auto, blue: result.blue.auto },
    { key: 'teleop', red: result.red.teleop, blue: result.blue.teleop },
    { key: 'endgame', red: result.red.endgame, blue: result.blue.endgame },
    { key: 'form', red: result.red.form, blue: result.blue.form },
  ];

  const size = 220;
  const centre = size / 2;
  const radius = centre - 26;

  const point = (index: number, share: number) => {
    const angle = (Math.PI * 2 * index) / axes.length - Math.PI / 2;
    return [centre + Math.cos(angle) * radius * share, centre + Math.sin(angle) * radius * share];
  };

  const path = (pickRed: boolean) =>
    axes
      .map((axis, index) => {
        const peak = Math.max(axis.red ?? 0, axis.blue ?? 0, 1);
        const value = (pickRed ? axis.red : axis.blue) ?? 0;
        const [x, y] = point(index, Math.max(0.04, value / peak));
        return `${index === 0 ? 'M' : 'L'}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(' ') + ' Z';

  return (
    <div className="flex items-center justify-center">
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={labels.comparison}>
        {[0.25, 0.5, 0.75, 1].map((ring) => (
          <polygon
            key={ring}
            points={axes
              .map((_, index) => point(index, ring).map((value) => value.toFixed(1)).join(','))
              .join(' ')}
            fill="none"
            stroke="currentColor"
            className="text-hairline"
            strokeWidth="1"
          />
        ))}

        {axes.map((axis, index) => {
          const [x, y] = point(index, 1.16);
          return (
            <text
              key={axis.key}
              x={x}
              y={y}
              textAnchor="middle"
              dominantBaseline="middle"
              className="fill-current text-dim"
              style={{ fontSize: 9 }}
            >
              {labels.rows[axis.key]}
            </text>
          );
        })}

        <path d={path(true)} className="fill-allianceRed/20 stroke-allianceRed" strokeWidth="1.5" />
        <path d={path(false)} className="fill-allianceBlue/20 stroke-allianceBlue" strokeWidth="1.5" />
      </svg>
    </div>
  );
}

/** "Blue is favoured because ..." -- from the measured gaps, in order of size. */
function explain(result: Simulation, labels: SimulatorLabels): string {
  if (result.favoured === 'even' || result.reasons.length === 0) return labels.even;

  const side = result.favoured === 'red' ? labels.red : labels.blue;
  const mine = result.reasons.filter((reason) => reason.favours === result.favoured).slice(0, 3);
  if (mine.length === 0) return labels.even;

  const parts = mine.map((reason) =>
    labels.reasons[reason.key].replace('{gap}', String(Math.round(reason.gap * 10) / 10)),
  );

  return `${labels.favoured.replace('{alliance}', side)} ${labels.because} ${parts.join(', ')}.`;
}

/** Only the three fields the history needs, off whatever the API returned. */
function strip(team: { number: number; name: string | null; country: string | null }): SimTeam {
  return { number: team.number, name: team.name, country: team.country };
}

/**
 * "Share": puts the current pairing on the page's own URL and copies that to
 * the clipboard, so a teammate who opens it sees these four teams already
 * seated. The scenario never leaves the URL -- no server record is created --
 * matching the rest of this panel's history, which also never leaves the
 * device unless someone chooses to send it.
 */
function ShareLink({
  red,
  blue,
  label,
  done,
}: {
  red: number[];
  blue: number[];
  label: string;
  done: string;
}) {
  const [copied, setCopied] = useState(false);

  return (
    <button
      type="button"
      onClick={() => {
        const url = new URL(window.location.href);
        url.searchParams.set('red', red.join(','));
        url.searchParams.set('blue', blue.join(','));
        void navigator.clipboard?.writeText(url.toString()).then(() => {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        });
      }}
      className="rounded-lg border border-hairline px-2.5 py-1.5 text-[13px] font-bold uppercase tracking-[0.08em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
    >
      {copied ? done : label}
    </button>
  );
}

/**
 * The last few pairings, short enough to scan.
 *
 * A row says who played whom and who was favoured; opening one adds the
 * expected scores and the date. That split is the point of the list: five full
 * predictions would be a page, and five lines are a glance.
 */
function PastList({
  past,
  season,
  labels,
  locale,
  onReopen,
  onClear,
}: {
  past: SimPast[];
  season: number;
  labels: SimulatorLabels;
  locale: string;
  onReopen: (entry: SimPast) => void;
  onClear: () => void;
}) {
  const [openAt, setOpenAt] = useState<number | null>(null);

  if (past.length === 0) return <Empty>{labels.historyEmpty}</Empty>;

  return (
    <div className="rounded-lg border border-hairline bg-panel2/40">
      <ul>
        {past.map((entry) => {
          const open = openAt === entry.at;
          const redAhead = entry.redWin >= entry.blueWin;
          const side = (teams: SimTeam[]) => teams.map((team) => team.number).join(' + ') || '--';

          return (
            <li key={entry.at} className="border-b border-hairline last:border-0">
              <button
                type="button"
                onClick={() => setOpenAt(open ? null : entry.at)}
                aria-expanded={open}
                className="flex w-full flex-wrap items-center gap-x-2 gap-y-1 px-2.5 py-2 text-left transition hover:bg-panel2"
              >
                <span className="nums text-[13.5px] font-bold text-allianceRed">{side(entry.red)}</span>
                <span className="text-[12.5px] uppercase tracking-[0.1em] text-dim">{'vs'}</span>
                <span className="nums text-[13.5px] font-bold text-allianceBlue">{side(entry.blue)}</span>
                <span
                  className={cx(
                    'nums ml-auto text-[13.5px] font-bold',
                    redAhead ? 'text-allianceRed' : 'text-allianceBlue',
                  )}
                >
                  {pct(Math.max(entry.redWin, entry.blueWin), 0)}
                </span>
              </button>

              {open && (
                <div className="space-y-2 px-2.5 pb-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    {(['red', 'blue'] as const).map((which) => (
                      <div
                        key={which}
                        className={cx(
                          'rounded border p-2',
                          which === 'red'
                            ? 'border-allianceRed/40 bg-allianceRed/10'
                            : 'border-allianceBlue/40 bg-allianceBlue/10',
                        )}
                      >
                        <span
                          className={cx('label', which === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}
                        >
                          {which === 'red' ? labels.red : labels.blue}
                        </span>
                        <div className="nums mt-0.5 text-lg font-bold text-ink">
                          {pct(which === 'red' ? entry.redWin : entry.blueWin, 0)}
                        </div>
                        <div className="nums text-[13px] text-muted">
                          {labels.expected} {fmt(which === 'red' ? entry.expectedRed : entry.expectedBlue, 0)}
                        </div>
                        <ul className="mt-1 space-y-0.5">
                          {(which === 'red' ? entry.red : entry.blue).map((team) => (
                            <li key={team.number} className="nums truncate text-[13px] text-dim">
                              <span className="font-bold text-ink">{team.number}</span>{' '}
                              {team.name ?? ''}
                            </li>
                          ))}
                        </ul>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="nums text-[13px] text-dim">
                      {new Date(entry.at * 1000).toLocaleString(locale, {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                      {entry.season !== season ? ` · ${entry.season}` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => onReopen(entry)}
                      className="rounded border border-crimson/50 px-2 py-1 text-[13px] font-bold text-crimsonText transition hover:bg-crimson/10"
                    >
                      {labels.historyOpen}
                    </button>
                  </div>
                </div>
              )}
            </li>
          );
        })}
      </ul>

      <div className="border-t border-hairline px-2.5 py-1.5 text-right">
        <button
          type="button"
          onClick={onClear}
          className="text-[13px] font-semibold text-dim transition hover:text-magma"
        >
          {labels.historyClear}
        </button>
      </div>
    </div>
  );
}

function SlotGroup({
  label,
  alliance,
  teams,
  season,
  labels,
  eventTeams,
  eventName,
  recent,
  favourites,
  onPick,
}: {
  label: string;
  alliance: 'red' | 'blue';
  teams: (TeamHit | null)[];
  season: number;
  labels: SimulatorLabels;
  eventTeams: SimTeam[];
  eventName?: string | null;
  recent: SimTeam[];
  favourites: SimTeam[];
  onPick: (index: number, team: TeamHit | null) => void;
}) {
  return (
    <div
      className={cx(
        'space-y-2 rounded-lg border p-2.5',
        alliance === 'red' ? 'border-allianceRed/40 bg-allianceRed/5' : 'border-allianceBlue/40 bg-allianceBlue/5',
      )}
    >
      <span className={cx('label', alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>{label}</span>
      {teams.map((team, index) => (
        <TeamSlot
          key={index}
          team={team}
          season={season}
          labels={labels}
          eventTeams={eventTeams}
          eventName={eventName}
          recent={recent}
          favourites={favourites}
          taken={teams.filter(Boolean).map((entry) => entry!.number)}
          onPick={(picked) => onPick(index, picked)}
        />
      ))}
    </div>
  );
}

/** One seat: a search field until a team is chosen, then the team. */
function TeamSlot({
  team,
  season,
  labels,
  eventTeams,
  eventName,
  recent,
  favourites,
  taken,
  onPick,
}: {
  team: TeamHit | null;
  season: number;
  labels: SimulatorLabels;
  eventTeams: SimTeam[];
  eventName?: string | null;
  recent: SimTeam[];
  favourites: SimTeam[];
  /** Already in this alliance, so the same team is not offered twice. */
  taken: number[];
  onPick: (team: TeamHit | null) => void;
}) {
  const [value, setValue] = useState('');
  const [hits, setHits] = useState<TeamHit[]>([]);
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    const query = value.trim();
    if (team || query.length < 2) {
      setHits([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}&season=${season}`)
        .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
        .then((data: { teams?: TeamHit[] }) => {
          if (!cancelled) setHits((data.teams ?? []).slice(0, 6));
        })
        .catch(() => {
          if (!cancelled) setHits([]);
        });
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value, season, team]);

  if (team) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-hairline bg-panel2 px-2 py-1.5">
        <TeamAvatar teamNumber={team.number} season={season} size={24} />
        {countryCode(team.country) && (
          <Flag code={countryCode(team.country)!} title={team.country ?? ''} size="sm" />
        )}
        {/* The number opens the team; the cross only clears the seat. */}
        <LocaleLink
          href={`/${season}/teams/${team.number}`}
          className="nums min-w-0 flex-1 truncate text-[13.5px] font-bold text-ink transition hover:text-crimsonText"
        >
          {team.number}
          <span className="ml-2 font-normal text-dim">{team.name ?? ''}</span>
        </LocaleLink>
        <button
          type="button"
          onClick={() => {
            onPick(null);
            setValue('');
          }}
          aria-label={labels.clear}
          className="shrink-0 rounded border border-hairline px-1.5 text-[13px] text-dim transition hover:border-magma/40 hover:text-magma"
        >
          {'✕'}
        </button>
      </div>
    );
  }

  /**
   * The shortcuts, shown while the field is empty.
   *
   * They replace typing, so they belong where typing would start -- under the
   * field, the moment it is focused -- and they go away as soon as there is
   * anything to search for, because then the results are the better answer.
   */
  const shortcuts: { label: string; teams: SimTeam[]; empty?: string }[] = [
    // The open event first: it is the thing on screen, so it is the likeliest
    // source of the next pick.
    ...(eventTeams.length > 0
      ? [
          {
            label: labels.atEvent.replace('{event}', eventName ?? ''),
            teams: eventTeams,
          },
        ]
      : []),
    { label: labels.favourites, teams: favourites, empty: labels.noFavourites },
    { label: labels.recent, teams: recent },
  ];
  const showShortcuts =
    focused && value.trim().length === 0 && shortcuts.some((group) => group.teams.length > 0 || group.empty);

  return (
    <div className="relative">
      <SearchWrap className="flex-1">
        <SearchIcon size="sm" />
        <input
          value={value}
          onChange={(event) => setValue(event.target.value)}
          onFocus={() => setFocused(true)}
          // Delayed, because the blur lands before the click on a shortcut and
          // would take the shortcut away before it could be pressed.
          onBlur={() => setTimeout(() => setFocused(false), 150)}
          placeholder={labels.pick}
          aria-label={labels.slot}
          className={searchFieldClass('sm')}
        />
      </SearchWrap>

      {showShortcuts && (
        <div className="scroll-thin absolute left-0 right-0 top-10 z-40 max-h-[22rem] overflow-auto rounded-lg border border-hairline bg-carbon shadow-2xl">
          {shortcuts.map((group) => {
            const offered = group.teams.filter((entry) => !taken.includes(entry.number));
            if (offered.length === 0 && !group.empty) return null;

            return (
              <div key={group.label} className="border-b border-hairline last:border-0">
                <p className="label truncate px-2 pt-1.5">{group.label}</p>

                {offered.length === 0 ? (
                  <p className="px-2 pb-1.5 pt-0.5 text-[13px] text-dim">{group.empty}</p>
                ) : (
                  <ul className="pb-1">
                    {offered.map((entry) => (
                      <li key={entry.number}>
                        <button
                          type="button"
                          onClick={() => {
                            onPick(entry);
                            setValue('');
                            setFocused(false);
                          }}
                          className="flex w-full items-center gap-2 px-2 py-1 text-left transition hover:bg-panel2"
                        >
                          <TeamAvatar teamNumber={entry.number} season={season} size={20} />
                          {countryCode(entry.country) && (
                            <Flag code={countryCode(entry.country)!} title={entry.country ?? ''} size="sm" />
                          )}
                          <span className="nums text-[13.5px] font-bold text-ink">{entry.number}</span>
                          <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{entry.name ?? ''}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}

      {hits.length > 0 && (
        <ul className="scroll-thin absolute left-0 right-0 top-10 z-40 max-h-[22rem] overflow-auto rounded-lg border border-hairline bg-carbon shadow-2xl">
          {hits.map((hit) => (
            <li key={hit.number}>
              <button
                type="button"
                onClick={() => {
                  onPick(hit);
                  setValue('');
                  setHits([]);
                }}
                className="flex w-full items-center gap-2 border-b border-hairline px-2 py-1.5 text-left transition last:border-0 hover:bg-panel2"
              >
                <TeamAvatar teamNumber={hit.number} season={season} size={20} />
                {countryCode(hit.country) && (
                  <Flag code={countryCode(hit.country)!} title={hit.country ?? ''} size="sm" />
                )}
                <span className="nums text-[13.5px] font-bold text-ink">{hit.number}</span>
                <span className="min-w-0 flex-1 truncate text-[13px] text-dim">{hit.name ?? ''}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
