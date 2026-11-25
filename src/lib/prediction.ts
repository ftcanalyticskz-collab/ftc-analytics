import type { EventTeamRow } from './event';
import type { PriorOpr } from './providers/ftcScout';
import type { AllianceColor, MatchRecord } from './types';

/**
 * Match prediction, calculated here from official event data.
 *
 * The model is deliberately the simplest one that can be checked: an alliance's
 * expected score is the sum of its teams' penalty-free OPR, which is what OPR
 * means. Everything interesting is in the second half -- how wrong that model
 * has been *at this event*.
 *
 * The spread is not a constant picked to make the numbers look good. Every
 * match already played here is run through the same model, and the standard
 * deviation of its errors becomes the spread used for the matches still to
 * come. A chaotic event produces a wide spread and cautious percentages; a
 * predictable one produces a narrow spread and confident ones. When too few
 * matches have been played to measure that, the prediction says so and is
 * marked low confidence rather than quietly using a guess.
 *
 * Nothing here is a result. A prediction is labelled as an estimate everywhere
 * it is shown, and it never replaces or overwrites a published score.
 */

export type Confidence = 'high' | 'medium' | 'low';

export interface PredictionFactor {
  key: string;
  red: number | null;
  blue: number | null;
  edge: AllianceColor | 'even';
}

/** The projected score of one alliance, phase by phase. */
export interface ProjectedScore {
  auto: number | null;
  teleop: number | null;
  endgame: number | null;
  /** Penalty points this side is projected to concede to the other. */
  penalty: number | null;
  total: number;
}

/**
 * One thing worth saying about an alliance, as data rather than a sentence.
 *
 * Phrasing belongs to the dictionary; this says which alliance, which case, and
 * which teams and phases it is about, so the same finding reads in any
 * language and nothing is asserted that was not measured.
 */
export interface AllianceInsight {
  alliance: AllianceColor;
  kind: 'overlap' | 'complement' | 'carry';
  /** The phase both partners lead in, for `overlap`. */
  phase?: 'auto' | 'teleop' | 'endgame';
  /** One phase per team, in team order, for `complement`. */
  phases?: ('auto' | 'teleop' | 'endgame')[];
  teams: number[];
  /** Share of the alliance's OPR carried by `teams[0]`, for `carry`. */
  share?: number;
}

export interface MatchForecast {
  expectedRed: number;
  expectedBlue: number;
  /** Expected red minus expected blue; positive favours red. */
  margin: number;
  redWin: number;
  blueWin: number;
  /**
   * The spread used for this match: the model's measured error at this event,
   * widened when the teams on the field have played too little for their OPR to
   * be firm.
   */
  spread: number;
  confidence: Confidence;
  /** How many played matches the spread was measured from. */
  sample: number;
  /** Whether the spread is measured here or a fallback. */
  measured: boolean;
  factors: PredictionFactor[];
  /** The expected score split by phase, with projected penalties. */
  projected: { red: ProjectedScore; blue: ProjectedScore };
  /** What stands out about each alliance's make-up. */
  insights: AllianceInsight[];
  /** Teams with no OPR yet, which is why a forecast may be missing. */
  missing: number[];
  /**
   * Команды, чьи цифры взяты с их прошлого турнира, а не с этого.
   *
   * До первого матча здесь таких все, и об этом надо сказать вслух: прогноз
   * построен на том, с чем команды приехали.
   */
  fromPrior: number[];
}

/**
 * The fallback spread, used only until an event has enough played matches to
 * measure its own. Chosen as a deliberately wide value so that an unmeasured
 * prediction is visibly unsure rather than falsely sharp.
 */
const FALLBACK_SPREAD = 55;

/** Below this many played matches the spread cannot be measured honestly. */
const MIN_SAMPLE = 8;

/** Above this, the measurement is stable enough to call the result confident. */
const GOOD_SAMPLE = 24;

/** The smallest spread worth believing: no event is truly deterministic. */
const MIN_SPREAD = 8;

/**
 * How much to widen the spread when the teams themselves are barely measured.
 *
 * The residual spread says how wrong the model has been *given* the OPRs. It
 * says nothing about how wrong the OPRs are, and after two matches they are
 * very wrong -- a team that happened to play alongside a strong partner carries
 * its score. Without this, a lopsided pairing of two barely-played teams
 * produced a 99% call from almost no evidence.
 */
function spreadInflation(thinnest: number): number {
  if (thinnest >= 6) return 1;
  if (thinnest >= 4) return 1.15;
  if (thinnest >= 2) return 1.35;
  return 1.7;
}

export class EventPredictor {
  private readonly byTeam: Map<number, EventTeamRow>;
  private readonly form: Map<number, number>;
  private readonly schedule: Map<number, number>;
  readonly spread: number;
  readonly sample: number;
  readonly measured: boolean;
  /** Penalty points an alliance has conceded per match here, on average. */
  private readonly penalty: number | null;

  /** Команды, взятые с прошлого турнира, а не с этого. */
  private readonly priorTeams: Set<number>;

  /**
   * @param prior OPR, с которым каждая команда приехала на турнир.
   *
   * Без него прогноз появлялся только после первых матчей: OPR считается по
   * сыгранному здесь, а до начала сыграного нет, и вся вкладка стояла с «нет
   * прогноза» ровно тогда, когда он нужен. Теперь недостающие цифры берутся с прошлого
   * турнира команды. Уверенность при этом не растёт: сыгранных здесь матчей у
   * такой команды ноль, так что разброс расширяется, а прогноз помечен как слабый.
   */
  constructor(teams: EventTeamRow[], matches: MatchRecord[], prior?: Map<number, PriorOpr>) {
    this.priorTeams = new Set();

    const rows = teams.map((team) => {
      if (team.opr !== null) return team;
      const before = prior?.get(team.teamNumber);
      if (!before) return team;

      this.priorTeams.add(team.teamNumber);
      return {
        ...team,
        opr: before.npOpr,
        autoOpr: before.autoOpr,
        teleOpr: before.teleOpr,
        // У прошлого турнира взяты только три цифры; эндгейм остаётся пустым,
        // и вывести его вычитанием нельзя -- это была бы выдуманная цифра.
        endgameOpr: null,
      } satisfies EventTeamRow;
    });

    this.byTeam = new Map(rows.map((team) => [team.teamNumber, team]));

    const played = matches.filter(
      (match) => match.played && match.red.totalNoPenalty !== null && match.blue.totalNoPenalty !== null,
    );

    this.form = recentForm(played);
    this.schedule = scheduleStrength(played, this.byTeam);

    /**
     * Penalties are not an OPR -- they come from the game being played, not
     * from a team's scoring. The honest projection is what this event has
     * actually been handing out per alliance, which is why it is the same
     * figure on both sides rather than a per-team guess.
     */
    const penalties = played.flatMap((match) =>
      [match.red.penalty, match.blue.penalty].filter((value): value is number => typeof value === 'number'),
    );
    this.penalty =
      penalties.length >= MIN_SAMPLE
        ? penalties.reduce((sum, value) => sum + value, 0) / penalties.length
        : null;

    const errors: number[] = [];
    for (const match of played) {
      const red = this.sumOpr(match, 'red');
      const blue = this.sumOpr(match, 'blue');
      if (red === null || blue === null) continue;

      const actual = (match.red.totalNoPenalty ?? 0) - (match.blue.totalNoPenalty ?? 0);
      errors.push(actual - (red - blue));
    }

    this.sample = errors.length;
    this.measured = errors.length >= MIN_SAMPLE;
    this.spread = this.measured ? Math.max(MIN_SPREAD, standardDeviation(errors)) : FALLBACK_SPREAD;
  }

  /** The forecast for one match, or null when a team has no OPR to work from. */
  forecast(match: MatchRecord): MatchForecast | null {
    const red = this.teamsOf(match, 'red');
    const blue = this.teamsOf(match, 'blue');
    if (red.length === 0 || blue.length === 0) return null;

    const missing = [...red, ...blue].filter((team) => this.byTeam.get(team)?.opr == null);

    const expectedRed = this.sumOpr(match, 'red');
    const expectedBlue = this.sumOpr(match, 'blue');
    if (expectedRed === null || expectedBlue === null) {
      return null;
    }

    const margin = expectedRed - expectedBlue;

    // Widened for how little the teams on this field have played, so the odds
    // reflect the uncertainty in their OPRs as well as the model's own error.
    const thinnest = Math.min(...[...red, ...blue].map((team) => this.byTeam.get(team)?.matchesPlayed ?? 0));
    const spread = this.spread * spreadInflation(thinnest);

    const redWin = normalCdf(margin / spread);

    return {
      expectedRed,
      expectedBlue,
      margin,
      redWin,
      blueWin: 1 - redWin,
      spread,
      confidence: this.confidenceFor(red, blue),
      sample: this.sample,
      measured: this.measured,
      missing,
      fromPrior: [...red, ...blue].filter((team) => this.priorTeams.has(team)),
      projected: {
        red: this.projection(red, expectedRed),
        blue: this.projection(blue, expectedBlue),
      },
      insights: [...this.insightsFor(red, 'red'), ...this.insightsFor(blue, 'blue')],
      factors: [
        this.factor('allianceOpr', red, blue, (team) => team.opr),
        this.factor('auto', red, blue, (team) => team.autoOpr),
        this.factor('teleop', red, blue, (team) => team.teleOpr),
        this.factor('endgame', red, blue, (team) => team.endgameOpr),
        this.mapFactor('recentForm', red, blue, this.form),
        this.mapFactor('schedule', red, blue, this.schedule),
      ],
    };
  }

  /**
   * The expected score split into phases.
   *
   * The phase OPRs are summed as they are: they come from the same fit as the
   * total, so they are shown as published rather than rescaled to add up to it.
   */
  private projection(teams: number[], total: number): ProjectedScore {
    const sum = (pick: (team: EventTeamRow) => number | null) => {
      const values = teams
        .map((team) => {
          const row = this.byTeam.get(team);
          return row ? pick(row) : null;
        })
        .filter((value): value is number => typeof value === 'number');
      return values.length > 0 ? values.reduce((a, b) => a + b, 0) : null;
    };

    return {
      auto: sum((team) => team.autoOpr),
      teleop: sum((team) => team.teleOpr),
      endgame: sum((team) => team.endgameOpr),
      penalty: this.penalty,
      total,
    };
  }

  /**
   * What the two robots on a side add up to.
   *
   * Three things are worth saying and all three are measurable: both partners
   * strongest in the same phase, each strongest in a different one, or one of
   * them carrying most of the alliance's output. Nothing else is claimed.
   */
  private insightsFor(teams: number[], alliance: AllianceColor): AllianceInsight[] {
    const rows = teams
      .map((team) => this.byTeam.get(team))
      .filter((row): row is EventTeamRow => Boolean(row) && row!.opr !== null);

    if (rows.length < 2) return [];

    const out: AllianceInsight[] = [];
    const leads = rows.map((row) => ({ team: row.teamNumber, phase: leadPhase(row) }));

    if (leads.every((entry) => entry.phase !== null)) {
      const phases = leads.map((entry) => entry.phase!) as ('auto' | 'teleop' | 'endgame')[];
      const same = phases.every((phase) => phase === phases[0]);

      out.push(
        same
          ? { alliance, kind: 'overlap', phase: phases[0], teams: leads.map((entry) => entry.team) }
          : { alliance, kind: 'complement', phases, teams: leads.map((entry) => entry.team) },
      );
    }

    const total = rows.reduce((sum, row) => sum + (row.opr ?? 0), 0);
    const best = [...rows].sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0))[0];
    const share = total > 0 ? (best.opr ?? 0) / total : 0;
    // Two-thirds of the output from one robot is a lopsided alliance.
    if (share >= 0.66) {
      out.push({ alliance, kind: 'carry', teams: [best.teamNumber], share });
    }

    return out;
  }

  /**
   * How much the forecast is worth: the spread must be measured, and every team
   * on the field must have played enough for its OPR to mean anything.
   */
  private confidenceFor(red: number[], blue: number[]): Confidence {
    if (!this.measured) return 'low';

    const played = [...red, ...blue].map((team) => this.byTeam.get(team)?.matchesPlayed ?? 0);
    const thinnest = Math.min(...played);

    if (this.sample >= GOOD_SAMPLE && thinnest >= 4) return 'high';
    if (thinnest >= 2) return 'medium';
    return 'low';
  }

  private teamsOf(match: MatchRecord, alliance: AllianceColor): number[] {
    return match.participants
      .filter((entry) => entry.alliance === alliance && !entry.surrogate)
      .map((entry) => entry.teamNumber);
  }

  /** Summed penalty-free OPR, or null when nobody on that side has one. */
  private sumOpr(match: MatchRecord, alliance: AllianceColor): number | null {
    const values = this.teamsOf(match, alliance)
      .map((team) => this.byTeam.get(team)?.opr)
      .filter((value): value is number => typeof value === 'number');

    if (values.length === 0) return null;
    return values.reduce((sum, value) => sum + value, 0);
  }

  private factor(
    key: string,
    red: number[],
    blue: number[],
    pick: (team: EventTeamRow) => number | null,
  ): PredictionFactor {
    const sum = (teams: number[]) => {
      const values = teams
        .map((team) => {
          const row = this.byTeam.get(team);
          return row ? pick(row) : null;
        })
        .filter((value): value is number => typeof value === 'number');
      return values.length > 0 ? values.reduce((total, value) => total + value, 0) : null;
    };

    return edged(key, sum(red), sum(blue));
  }

  private mapFactor(key: string, red: number[], blue: number[], source: Map<number, number>): PredictionFactor {
    const sum = (teams: number[]) => {
      const values = teams.map((team) => source.get(team)).filter((value): value is number => value !== undefined);
      return values.length > 0 ? values.reduce((total, value) => total + value, 0) / values.length : null;
    };

    return edged(key, sum(red), sum(blue));
  }
}

/** The phase a team scores most of its points in, when one stands out. */
function leadPhase(row: EventTeamRow): 'auto' | 'teleop' | 'endgame' | null {
  const parts: { phase: 'auto' | 'teleop' | 'endgame'; value: number }[] = [
    { phase: 'auto', value: row.autoOpr ?? 0 },
    { phase: 'teleop', value: row.teleOpr ?? 0 },
    { phase: 'endgame', value: row.endgameOpr ?? 0 },
  ];

  const total = parts.reduce((sum, part) => sum + part.value, 0);
  if (total <= 0) return null;

  const top = parts.sort((a, b) => b.value - a.value)[0];
  // A phase that is not actually the bulk of the scoring is not a lead.
  return top.value / total >= 0.4 ? top.phase : null;
}

function edged(key: string, red: number | null, blue: number | null): PredictionFactor {
  if (red === null || blue === null) return { key, red, blue, edge: 'even' };
  // A difference under a point is noise, not an edge.
  if (Math.abs(red - blue) < 1) return { key, red, blue, edge: 'even' };
  return { key, red, blue, edge: red > blue ? 'red' : 'blue' };
}

/**
 * Average penalty-free alliance score over a team's three most recent matches:
 * what it has actually been putting up lately, rather than over the whole event.
 */
function recentForm(played: MatchRecord[]): Map<number, number> {
  const scores = new Map<number, number[]>();

  for (const match of played) {
    for (const entry of match.participants) {
      const side = entry.alliance === 'red' ? match.red : match.blue;
      if (side.totalNoPenalty === null) continue;
      const list = scores.get(entry.teamNumber) ?? [];
      list.push(side.totalNoPenalty);
      scores.set(entry.teamNumber, list);
    }
  }

  const form = new Map<number, number>();
  for (const [team, list] of scores) {
    const recent = list.slice(-3);
    form.set(team, recent.reduce((sum, value) => sum + value, 0) / recent.length);
  }
  return form;
}

/**
 * Strength of schedule: the average OPR of the opponents a team has faced. A
 * team whose record came against the strongest teams at the event has had a
 * harder time of it than the same record against the weakest.
 */
function scheduleStrength(played: MatchRecord[], byTeam: Map<number, EventTeamRow>): Map<number, number> {
  const faced = new Map<number, number[]>();

  for (const match of played) {
    for (const entry of match.participants) {
      const opponents = match.participants.filter((other) => other.alliance !== entry.alliance);
      const values = opponents
        .map((other) => byTeam.get(other.teamNumber)?.opr)
        .filter((value): value is number => typeof value === 'number');
      if (values.length === 0) continue;

      const list = faced.get(entry.teamNumber) ?? [];
      list.push(values.reduce((sum, value) => sum + value, 0) / values.length);
      faced.set(entry.teamNumber, list);
    }
  }

  const strength = new Map<number, number>();
  for (const [team, list] of faced) {
    strength.set(team, list.reduce((sum, value) => sum + value, 0) / list.length);
  }
  return strength;
}

function standardDeviation(values: number[]): number {
  if (values.length < 2) return FALLBACK_SPREAD;
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1);
  return Math.sqrt(variance);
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
