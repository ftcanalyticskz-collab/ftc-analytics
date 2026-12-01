import { cached } from './cache';
import { config } from './config';
import * as events from './providers/ftcEvents';
import { discoverCareerEvents, loadMatches, newSyncStats, toTeamMatchViews } from './sync';
import { metricStandings, storedMatchPage, storedTeamRows } from './seasonStore';
import { scanSeason } from './seasonScan';

/**
 * Alliance simulator: four teams chosen by hand, and what the season's own
 * numbers say about that pairing.
 *
 * The match predictor works inside one event, where it can measure its own
 * error from the matches already played there. This one is season-wide -- the
 * four teams need not have met, or even competed at the same event -- so the
 * uncertainty is measured season-wide too: a sample of real matches spread
 * across the whole scoring range is run through the same model, and the
 * standard deviation of its errors is the spread used here.
 *
 * Everything shown is measured. The explanation names the differences that
 * actually produced the number rather than asserting anything beyond them.
 */

export interface SimTeamStat {
  value: number | null;
  rank: number | null;
}

export interface SimTeam {
  number: number;
  name: string | null;
  country: string | null;
  opr: SimTeamStat;
  auto: SimTeamStat;
  teleop: SimTeamStat;
  endgame: SimTeamStat;
  /** How many teams are ranked this season, for context on a rank. */
  ranked: number | null;
  /** Average alliance score over this team's three most recent matches. */
  form: number | null;
  /** Average season OPR of the opponents it has faced. */
  schedule: number | null;
  lastEvent: {
    code: string;
    name: string | null;
    rank: number | null;
    opr: number | null;
    wins: number;
    losses: number;
    ties: number;
  } | null;
  /** The whole season's qualification record, across every event entered. */
  record: { wins: number; losses: number; ties: number };
  winRate: number | null;
  /** Matches played this season: how much the figures above rest on. */
  played: number;
}

export interface SimAlliance {
  teams: SimTeam[];
  opr: number;
  auto: number;
  teleop: number;
  endgame: number;
  form: number | null;
  schedule: number | null;
  /** Expected total, and the range one standard deviation either side. */
  expected: number;
  low: number;
  high: number;
  win: number;
}

/** One measured reason behind the verdict, for the written explanation. */
export interface SimReason {
  key: 'opr' | 'auto' | 'teleop' | 'endgame' | 'form' | 'schedule' | 'lastEvent';
  favours: 'red' | 'blue';
  /** The size of the difference, in the unit of that row. */
  gap: number;
}

/** How strong an edge is, in words the summary and the cards share. */
export type Impact = 'major' | 'strong' | 'moderate' | 'slight';

export type ConfidenceBand = 'veryHigh' | 'high' | 'medium' | 'low' | 'veryLow';

export interface KeyFactor {
  key: 'opr' | 'auto' | 'teleop' | 'endgame' | 'form' | 'schedule' | 'record';
  favours: 'red' | 'blue';
  /** The numeric gap, in that row's unit. */
  gap: number;
  impact: Impact;
  /** Set where the factor is a record rather than a number, e.g. "8-2 vs 2-8". */
  detail?: string;
}

export interface Highlight {
  key: 'oprGap' | 'teleopGap' | 'topContributor' | 'bestAuto';
  /** A number for a gap, a team number for a team. */
  value: number;
  label?: string | null;
  favours?: 'red' | 'blue';
}

export interface Chemistry {
  teams: number[];
  alliance: 'red' | 'blue';
  together: number;
  wins: number;
  winRate: number | null;
  averageScore: number | null;
}

export interface RiskFactor {
  key: 'neverPlayed' | 'smallSample' | 'autoVariance' | 'teleopVariance' | 'closeCall' | 'missingData';
  /** Whatever number makes the risk concrete, when there is one. */
  value?: number;
}

export interface PredictionAnalysis {
  confidence: ConfidenceBand;
  /** 0-1, the separation the band is drawn from. */
  confidenceScore: number;
  factors: KeyFactor[];
  highlights: Highlight[];
  chemistry: Chemistry[];
  risks: RiskFactor[];
}

export interface Simulation {
  red: SimAlliance;
  blue: SimAlliance;
  spread: number;
  /** Matches the spread was measured over. */
  sample: number;
  favoured: 'red' | 'blue' | 'even';
  reasons: SimReason[];
  analysis: PredictionAnalysis;
  /** Teams that could not be read, by number. */
  missing: number[];
}

/** Sampled across the season's scoring range, not only its best matches. */
const SAMPLE_SKIPS = [0, 900, 1800, 2700];
const SAMPLE_TAKE = 40;
const FALLBACK_SPREAD = 35;

/**
 * Насколько «сумма OPR» промахивается по сезону.
 *
 * Берётся выборка настоящих матчей на четырёх глубинах рейтинга -- чтобы в
 * ней были не только разгромы, -- и для каждого считается, на сколько счёт
 * альянса разошёлся с суммой OPR его команд. Стандартное отклонение этих
 * промахов и есть разброс, которым подписан прогноз.
 *
 * Считается по одной стороне матча, а не по разнице сторон: в хранилище
 * каждый альянс лежит своей строкой, и это та же величина с точностью до
 * корня из двух, на который и домножается результат.
 */
export async function getSeasonSpread(season: number): Promise<{ spread: number; sample: number }> {
  return cached(`seasonSpread:${season}`, config.ttl.static, async () => {
    const rows = await storedTeamRows(season, 'All');
    if (!rows) return { spread: FALLBACK_SPREAD, sample: 0 };

    // Сезонный OPR команды -- лучший её турнир, как и везде на сайте.
    const opr = new Map<number, number>();
    for (const row of rows) {
      if (row.npOpr == null) continue;
      const current = opr.get(row.teamNumber);
      if (current == null || row.npOpr > current) opr.set(row.teamNumber, row.npOpr);
    }

    const pages = await Promise.all(
      SAMPLE_SKIPS.map((skip) => storedMatchPage(season, 'All', 'npPoints', true, skip, SAMPLE_TAKE)),
    );

    const errors: number[] = [];
    for (const page of pages) {
      for (const row of page?.rows ?? []) {
        if (typeof row.npPoints !== 'number') continue;
        const predicted = row.teams.reduce((total, team) => total + (opr.get(team.number) ?? 0), 0);
        if (predicted <= 0) continue;
        errors.push(row.npPoints - predicted);
      }
    }

    if (errors.length < 20) return { spread: FALLBACK_SPREAD, sample: errors.length };

    const mean = errors.reduce((sum, value) => sum + value, 0) / errors.length;
    const variance = errors.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (errors.length - 1);

    // Разброс разницы двух независимых сторон -- в корень из двух больше.
    return { spread: Math.max(6, Math.sqrt(variance) * Math.SQRT2), sample: errors.length };
  });
}

/** Что один матч команды даёт симулятору. */
export interface TeamMatchFact {
  partners: number[];
  np: number | null;
  auto: number | null;
  teleop: number | null;
  won: boolean | null;
}

/**
 * Сезонные числа четырёх команд.
 *
 * Значения и места берутся из нашего сезонного хранилища -- там же, где стоит
 * мировой рейтинг. Турниры и матчи читаются у FIRST по карьере команды: в
 * хранилище лежат альянсы, а симулятору нужна разбивка счёта по фазам именно
 * у этой команды.
 */
async function loadTeams(
  season: number,
  numbers: number[],
): Promise<Map<number, { team: SimTeam; matches: TeamMatchFact[] }>> {
  const unique = [...new Set(numbers)].filter((team) => Number.isInteger(team) && team > 0);
  const out = new Map<number, { team: SimTeam; matches: TeamMatchFact[] }>();
  if (unique.length === 0) return out;

  // Сезонный OPR всех команд -- чтобы оценить, с кем команда уже играла.
  const rows = (await storedTeamRows(season, 'All')) ?? (await scanSeason(season, 'All')).teams;
  const seasonOpr = new Map<number, number>();
  for (const row of rows) {
    if (row.npOpr == null) continue;
    const current = seasonOpr.get(row.teamNumber);
    if (current == null || row.npOpr > current) seasonOpr.set(row.teamNumber, row.npOpr);
  }

  await Promise.all(
    unique.map(async (number) => {
      const built = await loadTeam(season, number, seasonOpr).catch(() => null);
      // Непрочитанная команда уходит в «missing», а не подставляется нулями.
      if (built) out.set(number, built);
    }),
  );

  return out;
}

async function loadTeam(
  season: number,
  number: number,
  seasonOpr: Map<number, number>,
): Promise<{ team: SimTeam; matches: TeamMatchFact[] } | null> {
  const sync = newSyncStats();

  const [identity, standings, discovery] = await Promise.all([
    events.getTeam(season, number).catch(() => null),
    metricStandings(season, number).catch(() => null),
    discoverCareerEvents(sync, number, season, null).catch(() => null),
  ]);
  if (!identity) return null;

  const inSeason = (discovery?.events ?? []).filter((entry) => entry.summary.season === season);

  const views = (
    await Promise.all(
      inSeason.map(async (entry) => {
        const matches = await loadMatches(sync, season, entry.summary.code).catch(() => []);
        return toTeamMatchViews(matches, number);
      }),
    )
  ).flat();

  const scores: number[] = [];
  const faced: number[] = [];
  const facts: TeamMatchFact[] = [];

  for (const view of views) {
    if (!view.match.played) continue;

    const ourSide = view.alliance === 'red' ? view.match.red : view.match.blue;
    const theirSide = view.alliance === 'red' ? view.match.blue : view.match.red;
    const np = ourSide.totalNoPenalty ?? ourSide.total;
    const theirs = theirSide.totalNoPenalty ?? theirSide.total;

    if (typeof np === 'number') scores.push(np);

    const against = view.opponents
      .map((team) => seasonOpr.get(team))
      .filter((value): value is number => typeof value === 'number');
    if (against.length > 0) faced.push(against.reduce((sum, value) => sum + value, 0) / against.length);

    facts.push({
      partners: view.partners,
      np: np ?? null,
      auto: ourSide.auto ?? null,
      // Ручное управление и финал матча вместе -- как в dcOpr по всему сайту.
      teleop:
        ourSide.teleop != null || ourSide.endgame != null
          ? (ourSide.teleop ?? 0) + (ourSide.endgame ?? 0)
          : null,
      won: typeof np === 'number' && typeof theirs === 'number' ? np > theirs : null,
    });
  }

  const recent = scores.slice(-3);

  let wins = 0;
  let losses = 0;
  let ties = 0;
  for (const entry of inSeason) {
    wins += entry.performance.record.wins;
    losses += entry.performance.record.losses;
    ties += entry.performance.record.ties;
  }
  const decided = wins + losses + ties;

  // Карьера отсортирована новыми сверху, поэтому последний турнир -- первый.
  const last = inSeason[0] ?? null;
  const stat = (pick: 'npOpr' | 'autoOpr' | 'teleOpr' | 'endgameOpr'): SimTeamStat => ({
    value: standings?.[pick].value ?? null,
    rank: standings?.[pick].rank ?? null,
  });

  return {
    matches: facts,
    team: {
      number,
      name: identity.nameShort || identity.nameFull || null,
      country: identity.country,
      opr: stat('npOpr'),
      auto: stat('autoOpr'),
      teleop: stat('teleOpr'),
      endgame: stat('endgameOpr'),
      ranked: standings?.npOpr.outOf ?? null,
      form: recent.length > 0 ? recent.reduce((sum, value) => sum + value, 0) / recent.length : null,
      schedule: faced.length > 0 ? faced.reduce((sum, value) => sum + value, 0) / faced.length : null,
      played: scores.length,
      record: { wins, losses, ties },
      winRate: decided > 0 ? wins / decided : null,
      lastEvent: last
        ? {
            code: last.summary.code,
            name: last.summary.name,
            rank: last.performance.rank,
            opr: last.performance.opr,
            wins: last.performance.record.wins,
            losses: last.performance.record.losses,
            ties: last.performance.record.ties,
          }
        : null,
    },
  };
}

function sum(teams: SimTeam[], pick: (team: SimTeam) => number | null): number {
  return teams.reduce((total, team) => total + (pick(team) ?? 0), 0);
}

function mean(teams: SimTeam[], pick: (team: SimTeam) => number | null): number | null {
  const values = teams.map(pick).filter((value): value is number => typeof value === 'number');
  return values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : null;
}

/**
 * How much to widen the spread.
 *
 * Two different reasons, and both widen it.
 *
 * The first is that the season spread says how well the OPRs explain the
 * matches, not how firm the OPRs are. After two matches they are not firm at
 * all.
 *
 * The second applies to every match, which is why nothing here returns 1: the
 * measured spread is not an honest forecast error, and the numbers below are
 * the measured size of that dishonesty.
 *
 * The spread is measured against season OPRs -- computed over every match of
 * the season, including the very match being checked. A number that already
 * contains the answer explains it suspiciously well. The giveaway is what the
 * contaminated figures claim at a dead heat: sampled over 1,147 matches of
 * 2026, alliances separated by five points of OPR appeared to win 72% of the
 * time. A five-point gap is a coin toss. Nothing that says otherwise is
 * forecasting; it is reading the result it was handed.
 *
 * So the error was measured again without that. For each match, every team's
 * strength was re-estimated from their *other* matches only, and the match
 * predicted from that -- a leave-one-out holdout, the same model, no answer
 * inside the inputs. It reports an honest number, and at a dead heat it
 * behaves: over 1,405 matches of 2025 a five-point gap won 54%, and a
 * fifteen-point gap 60%.
 *
 * The gap between the two measurements is what these factors are:
 *
 *   2026, teams around 10 matches in: 20.1 contaminated -> 35.1 honest, 1.75x
 *   2025, teams well into the season:  68.7 contaminated -> 80.0 honest, 1.16x
 *
 * The correction shrinks as a season matures, which is what it should do: the
 * fewer matches a team has played, the larger the share of its OPR that the
 * one match being predicted accounts for, and the more the measurement is
 * grading its own homework. Below ten matches there is no measurement to lean
 * on, so the factors keep climbing -- an OPR off three matches is a guess, and
 * widening is the only honest way to say so.
 */
function spreadInflation(thinnest: number): number {
  if (thinnest >= 20) return 1.2;
  if (thinnest >= 12) return 1.45;
  if (thinnest >= 8) return 1.75;
  if (thinnest >= 5) return 2.1;
  if (thinnest >= 3) return 2.6;
  return 3;
}

/**
 * Nothing is certain.
 *
 * A large enough gap drives the normal curve to 100%, which is a claim no
 * model about robots can make: a dead battery, a disconnection or a single
 * penalty is always possible and none of them are in these numbers. The odds
 * are held inside 5-95%, and that bound is a statement about the model, not
 * about the teams. It was 1-99%, which read as near-certainty on gaps the
 * model has no business being certain about.
 */
const MAX_CONFIDENCE = 0.95;

function clamp(chance: number): number {
  return Math.min(MAX_CONFIDENCE, Math.max(1 - MAX_CONFIDENCE, chance));
}

/** Φ(z), via the Abramowitz-Stegun error-function approximation. */
function normalCdf(z: number): number {
  const sign = z < 0 ? -1 : 1;
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-x * x);
  return 0.5 * (1 + sign * y);
}

export async function simulate(
  season: number,
  redNumbers: number[],
  blueNumbers: number[],
): Promise<Simulation | null> {
  const [{ spread, sample }, loaded] = await Promise.all([
    getSeasonSpread(season),
    loadTeams(season, [...redNumbers, ...blueNumbers]),
  ]);

  const pick = (numbers: number[]) =>
    numbers
      .map((number) => loaded.get(number)?.team)
      .filter((team): team is SimTeam => Boolean(team));

  const red = pick(redNumbers);
  const blue = pick(blueNumbers);
  if (red.length === 0 || blue.length === 0) return null;

  const expectedRed = sum(red, (team) => team.opr.value);
  const expectedBlue = sum(blue, (team) => team.opr.value);
  const margin = expectedRed - expectedBlue;

  const thinnest = Math.min(...[...red, ...blue].map((team) => team.played));
  const widened = spread * spreadInflation(thinnest);
  const winRed = clamp(normalCdf(margin / widened));

  /**
   * The spread measures the error of the *margin*, which is the two alliances'
   * errors combined. One alliance's own range is therefore narrower by root
   * two, which is what is shown beside its expected score.
   */
  const sideSpread = widened / Math.SQRT2;

  const build = (teams: SimTeam[], expected: number, win: number): SimAlliance => ({
    teams,
    opr: sum(teams, (team) => team.opr.value),
    auto: sum(teams, (team) => team.auto.value),
    teleop: sum(teams, (team) => team.teleop.value),
    endgame: sum(teams, (team) => team.endgame.value),
    form: mean(teams, (team) => team.form),
    schedule: mean(teams, (team) => team.schedule),
    expected,
    low: Math.max(0, expected - sideSpread),
    high: expected + sideSpread,
    win,
  });

  const redSide = build(red, expectedRed, winRed);
  const blueSide = build(blue, expectedBlue, 1 - winRed);

  const reasons: SimReason[] = [];
  const add = (key: SimReason['key'], redValue: number | null, blueValue: number | null, floor: number) => {
    if (redValue === null || blueValue === null) return;
    const gap = redValue - blueValue;
    if (Math.abs(gap) < floor) return;
    reasons.push({ key, favours: gap > 0 ? 'red' : 'blue', gap: Math.abs(gap) });
  };

  add('opr', redSide.opr, blueSide.opr, 2);
  add('auto', redSide.auto, blueSide.auto, 2);
  add('teleop', redSide.teleop, blueSide.teleop, 2);
  add('endgame', redSide.endgame, blueSide.endgame, 2);
  add('form', redSide.form, blueSide.form, 5);
  add('schedule', redSide.schedule, blueSide.schedule, 3);

  // Placement at each side's most recent event, averaged.
  const placing = (teams: SimTeam[]) => mean(teams, (team) => team.lastEvent?.rank ?? null);
  const redPlace = placing(red);
  const bluePlace = placing(blue);
  if (redPlace !== null && bluePlace !== null && Math.abs(redPlace - bluePlace) >= 2) {
    // A lower rank number is a better placement, so the sign is inverted.
    reasons.push({ key: 'lastEvent', favours: redPlace < bluePlace ? 'red' : 'blue', gap: Math.abs(redPlace - bluePlace) });
  }

  // Biggest differences first: that is the order the explanation reads in.
  reasons.sort((a, b) => b.gap - a.gap);

  return {
    red: redSide,
    blue: blueSide,
    spread: widened,
    sample,
    favoured: Math.abs(winRed - 0.5) < 0.02 ? 'even' : winRed > 0.5 ? 'red' : 'blue',
    reasons,
    analysis: analyse({
      red: redSide,
      blue: blueSide,
      redNumbers: red.map((team) => team.number),
      blueNumbers: blue.map((team) => team.number),
      facts: new Map([...loaded].map(([number, entry]) => [number, entry.matches])),
      winRed,
      spread: widened,
      sample,
      thinnest,
    }),
    missing: [...redNumbers, ...blueNumbers].filter((number) => !loaded.has(number)),
  };
}

/** Where an edge stops being noise and starts being decisive, in points. */
function impactOf(gap: number): Impact {
  if (gap >= 40) return 'major';
  if (gap >= 20) return 'strong';
  if (gap >= 8) return 'moderate';
  return 'slight';
}

function deviation(values: number[]): number | null {
  if (values.length < 3) return null;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  return Math.sqrt(values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1));
}

/**
 * The reasoning behind the number: what separates the alliances, which team
 * carries each side, how the partners have done together, and what would have
 * to be true for the forecast to be wrong.
 *
 * Every item is read off the season's own record. Where there is no evidence --
 * partners who have never shared a field, a team with two matches played --
 * that absence is reported as a risk rather than filled in.
 */
function analyse(input: {
  red: SimAlliance;
  blue: SimAlliance;
  redNumbers: number[];
  blueNumbers: number[];
  facts: Map<number, TeamMatchFact[]>;
  winRed: number;
  spread: number;
  sample: number;
  thinnest: number;
}): PredictionAnalysis {
  const { red, blue, winRed, spread, sample, thinnest } = input;

  const factors: KeyFactor[] = [];
  const add = (key: KeyFactor['key'], redValue: number | null, blueValue: number | null, detail?: string) => {
    if (redValue === null || blueValue === null) return;
    const gap = Math.abs(redValue - blueValue);
    if (gap < 1) return;
    factors.push({ key, favours: redValue > blueValue ? 'red' : 'blue', gap, impact: impactOf(gap), detail });
  };

  add('opr', red.opr, blue.opr);
  add('auto', red.auto, blue.auto);
  add('teleop', red.teleop, blue.teleop);
  add('endgame', red.endgame, blue.endgame);
  add('form', red.form, blue.form);
  add('schedule', red.schedule, blue.schedule);

  // The season record is a count, not a score, so it carries its own wording.
  const recordOf = (teams: SimTeam[]) =>
    teams.reduce(
      (total, team) => ({
        wins: total.wins + team.record.wins,
        losses: total.losses + team.record.losses,
        ties: total.ties + team.record.ties,
      }),
      { wins: 0, losses: 0, ties: 0 },
    );
  const redRecord = recordOf(red.teams);
  const blueRecord = recordOf(blue.teams);
  const redPlayed = redRecord.wins + redRecord.losses + redRecord.ties;
  const bluePlayed = blueRecord.wins + blueRecord.losses + blueRecord.ties;

  if (redPlayed > 0 && bluePlayed > 0) {
    const redRate = redRecord.wins / redPlayed;
    const blueRate = blueRecord.wins / bluePlayed;
    if (Math.abs(redRate - blueRate) >= 0.05) {
      factors.push({
        key: 'record',
        favours: redRate > blueRate ? 'red' : 'blue',
        gap: Math.abs(redRate - blueRate) * 100,
        impact: impactOf(Math.abs(redRate - blueRate) * 100),
        detail: `${redRecord.wins}-${redRecord.losses} vs ${blueRecord.wins}-${blueRecord.losses}`,
      });
    }
  }

  factors.sort((a, b) => b.gap - a.gap);

  // The standout numbers, as cards.
  const everyone = [...red.teams, ...blue.teams];
  const topContributor = everyone.reduce<SimTeam | null>(
    (found, team) => (!found || (team.opr.value ?? 0) > (found.opr.value ?? 0) ? team : found),
    null,
  );
  const bestAuto = everyone.reduce<SimTeam | null>(
    (found, team) => (!found || (team.auto.value ?? 0) > (found.auto.value ?? 0) ? team : found),
    null,
  );

  const highlights: Highlight[] = [
    {
      key: 'oprGap',
      value: Math.abs(red.opr - blue.opr),
      favours: red.opr >= blue.opr ? 'red' : 'blue',
    },
    {
      key: 'teleopGap',
      value: Math.abs(red.teleop - blue.teleop),
      favours: red.teleop >= blue.teleop ? 'red' : 'blue',
    },
  ];
  if (topContributor) {
    highlights.push({
      key: 'topContributor',
      value: topContributor.number,
      label: topContributor.name,
      favours: red.teams.includes(topContributor) ? 'red' : 'blue',
    });
  }
  if (bestAuto) {
    highlights.push({
      key: 'bestAuto',
      value: bestAuto.number,
      label: bestAuto.name,
      favours: red.teams.includes(bestAuto) ? 'red' : 'blue',
    });
  }

  /**
   * Chemistry: only what the two partners have actually done together. A pair
   * with no shared matches gets no figure, and that becomes a risk below.
   */
  const chemistry: Chemistry[] = [];
  for (const [alliance, numbers] of [
    ['red', input.redNumbers],
    ['blue', input.blueNumbers],
  ] as const) {
    if (numbers.length < 2) continue;

    const [first, second] = numbers;
    const shared = (input.facts.get(first) ?? []).filter((match) => match.partners.includes(second));
    const scored = shared.map((match) => match.np).filter((value): value is number => typeof value === 'number');
    const decided = shared.filter((match) => match.won !== null);
    const wins = decided.filter((match) => match.won).length;

    chemistry.push({
      teams: [first, second],
      alliance,
      together: shared.length,
      wins,
      winRate: decided.length > 0 ? wins / decided.length : null,
      averageScore: scored.length > 0 ? scored.reduce((sum, value) => sum + value, 0) / scored.length : null,
    });
  }

  const risks: RiskFactor[] = [];
  if (chemistry.some((entry) => entry.together === 0)) risks.push({ key: 'neverPlayed' });
  if (thinnest < 6) risks.push({ key: 'smallSample', value: thinnest });
  if (Math.abs(winRed - 0.5) < 0.15) risks.push({ key: 'closeCall' });
  if (everyone.some((team) => team.opr.value === null)) risks.push({ key: 'missingData' });

  const autoSpread = deviation(
    everyone.flatMap((team) =>
      (input.facts.get(team.number) ?? []).map((match) => match.auto).filter((value): value is number => value !== null),
    ),
  );
  const teleopSpread = deviation(
    everyone.flatMap((team) =>
      (input.facts.get(team.number) ?? [])
        .map((match) => match.teleop)
        .filter((value): value is number => value !== null),
    ),
  );
  if (autoSpread !== null && autoSpread >= 12) risks.push({ key: 'autoVariance', value: Math.round(autoSpread) });
  if (teleopSpread !== null && teleopSpread >= 45) {
    risks.push({ key: 'teleopVariance', value: Math.round(teleopSpread) });
  }

  /**
   * Confidence combines the three things that make a forecast trustworthy: how
   * far apart the alliances are relative to the model's error, how much the
   * spread itself rests on, and how much the teams have played.
   */
  const separation = Math.min(1, Math.abs(red.opr - blue.opr) / (spread * 2));
  const evidence = Math.min(1, sample / 120);
  const experience = Math.min(1, thinnest / 10);
  const confidenceScore = separation * 0.6 + evidence * 0.2 + experience * 0.2;

  const confidence: ConfidenceBand =
    confidenceScore >= 0.8
      ? 'veryHigh'
      : confidenceScore >= 0.62
        ? 'high'
        : confidenceScore >= 0.45
          ? 'medium'
          : confidenceScore >= 0.3
            ? 'low'
            : 'veryLow';

  return { confidence, confidenceScore, factors, highlights, chemistry, risks };
}
