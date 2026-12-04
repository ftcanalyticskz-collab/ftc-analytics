/**
 * The normalized domain model. Providers are mapped into these shapes once, in
 * the sync layer, so every engine and every component speaks one language and
 * no component ever sees a provider-specific key.
 */

export type ProviderName = 'ftc-events' | 'ftc-scout' | 'derived' | 'upload';

export type AllianceColor = 'red' | 'blue';

export type MatchLevel = 'qualification' | 'playoff' | 'final' | 'practice';

export type MatchOutcome = 'win' | 'loss' | 'tie' | 'unplayed';

export interface Attribution {
  /** Which provider the field came from, surfaced in the UI as a source badge. */
  source: ProviderName;
  fetchedAt: string;
}

// ---------------------------------------------------------------------------
// Team
// ---------------------------------------------------------------------------

export interface TeamProfile {
  number: number;
  name: string;
  organization: string | null;
  school: string | null;
  city: string | null;
  state: string | null;
  region: string | null;
  country: string | null;
  rookieYear: number | null;
  website: string | null;
  sponsors: string[];
  season: number;
  source: ProviderName;
}

/** Season-level analytics owned by FTC Scout, normalized across game years. */
export interface TeamAnalytics {
  season: number;
  /** Total OPR -- FTC Scout's headline strength metric. */
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
  /** World rank of total OPR, and how many ranked teams there are. */
  oprRank: number | null;
  rankedTeams: number | null;
  /** 0-1, share of the field this team outranks. */
  oprPercentile: number | null;
  /**
   * Expected Points Added: points this team is worth relative to the median
   * team in the same season, derived from OPR. FTC Scout publishes OPR, not
   * EPA, so this is computed here and labelled as derived in the UI.
   */
  epa: number | null;
  source: ProviderName;
}

export interface RecordLine {
  wins: number;
  losses: number;
  ties: number;
}

export interface TeamEventPerformance {
  season: number;
  eventCode: string;
  eventName: string | null;
  rank: number | null;
  rankingPoints: number;
  record: RecordLine;
  matchesPlayed: number;
  avgScore: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
  maxScore: number | null;
  /** (opponents' npOPR - partners' npOPR) / field average, this event's quals only. */
  scheduleTilt: number | null;
  startDate: string | null;
  finished: boolean;
}

// ---------------------------------------------------------------------------
// Event
// ---------------------------------------------------------------------------

export interface EventSummary {
  season: number;
  code: string;
  name: string;
  /** Set when this event is a division of a larger championship. */
  divisionCode: string | null;
  type: string | null;
  regionCode: string | null;
  venue: string | null;
  address: string | null;
  city: string | null;
  state: string | null;
  country: string | null;
  timezone: string | null;
  startDate: string | null;
  endDate: string | null;
  started: boolean;
  ongoing: boolean;
  finished: boolean;
  remote: boolean;
  fieldCount: number | null;
  liveStream: string | null;
  /** Регистрация/сайт турнира у организатора -- не стрим, но единственная ссылка, когда стрима ещё нет. */
  website: string | null;
  source: ProviderName;
  /** How the discovery step classified this event for the team. */
  activity: 'live' | 'upcoming' | 'completed';
}

export interface RankingRow {
  teamNumber: number;
  teamName: string | null;
  rank: number;
  rankingPoints: number;
  tieBreaker1: number;
  tieBreaker2: number;
  record: RecordLine;
  matchesPlayed: number;
  dq: number;
  avgScore: number | null;
  source: ProviderName;
}

export interface MatchParticipant {
  teamNumber: number;
  teamName: string | null;
  /** Where the team is from, so a match table can show its flag. */
  country: string | null;
  alliance: AllianceColor;
  station: number;
  surrogate: boolean;
  noShow: boolean;
  dq: boolean;
}

export interface MatchScoreBreakdown {
  total: number | null;
  totalNoPenalty: number | null;
  auto: number | null;
  teleop: number | null;
  endgame: number | null;
  penalty: number | null;
  rankingPoints: number | null;
  /**
   * The provider's own score fields for this season, untouched.
   *
   * The rest of this interface is normalised across game years, which is what
   * makes season-agnostic code possible -- but it also throws away everything
   * the game was actually about. A BioBuzz match is hive and garden and park;
   * Decode was artifacts and patterns. Kept raw and rendered only where the
   * detail is the point.
   */
  raw: Record<string, number | boolean> | null;
}

export interface MatchRecord {
  key: string;
  matchNumber: number;
  level: MatchLevel;
  series: number;
  label: string;
  field: string | null;
  scheduledAt: string | null;
  actualStart: string | null;
  played: boolean;
  red: MatchScoreBreakdown;
  blue: MatchScoreBreakdown;
  participants: MatchParticipant[];
  source: ProviderName;
}

/** A match viewed from the subject team's seat. */
export interface TeamMatchView {
  match: MatchRecord;
  alliance: AllianceColor;
  station: number;
  outcome: MatchOutcome;
  ourScore: number | null;
  theirScore: number | null;
  margin: number | null;
  partners: number[];
  opponents: number[];
  /** Ranking points this match added, when the game's RP rules are known. */
  rankingImpact: number | null;
}

export interface AwardRow {
  name: string;
  teamNumber: number;
  series: number;
  person: string | null;
  source: ProviderName;
}

export interface AllianceSelectionRow {
  number: number;
  captain: number | null;
  picks: number[];
  backup: number | null;
  name: string | null;
  source: ProviderName;
}

// ---------------------------------------------------------------------------
// Intelligence
// ---------------------------------------------------------------------------

export type PowerTier = 'Elite' | 'Strong' | 'Competitive' | 'Average' | 'Developing';

export interface PowerScoreBreakdown {
  score: number;
  tier: PowerTier;
  components: {
    label: string;
    weight: number;
    /** 0-100 normalized component input. */
    normalized: number;
    /** Points this component contributed to the final score. */
    contribution: number;
    /** The raw value behind the component, for the UI tooltip. */
    raw: number | null;
  }[];
  /** 0-1 -- how much real data backed the score. */
  dataQuality: number;
  /**
   * True when under half the formula's weight was backed by data -- typically a
   * team that has not played yet. The score is still the best estimate
   * available, but it must not be presented as a settled rating.
   */
  provisional: boolean;
}

export type ThreatLevel = 'Critical' | 'High' | 'Moderate' | 'Low' | 'Minimal';

export interface FormPoint {
  label: string;
  score: number | null;
  outcome: MatchOutcome;
  opponentStrength: number | null;
}

/** The full intelligence picture for one team. Used for us and for every scouted team. */
export interface TeamDossier {
  teamNumber: number;
  teamName: string;
  rank: number | null;
  rankingPoints: number;
  record: RecordLine;
  matchesPlayed: number;

  analytics: TeamAnalytics;
  avgScore: number | null;
  maxScore: number | null;
  winRate: number | null;
  /** 0-1 -- consistency of scoring output (1 means very repeatable). */
  reliability: number | null;
  /** 0-1 -- weighted results over the last matches. */
  recentForm: number | null;

  power: PowerScoreBreakdown;
  threat: ThreatLevel;
  strengths: string[];
  weaknesses: string[];
  form: FormPoint[];
  history: TeamEventPerformance[];
  rankTrend: number | null;
}

export interface AllianceAnalysis {
  alliance: AllianceColor;
  teams: number[];
  powerScore: number;
  /** 0-100 -- how well the members' roles complement rather than duplicate. */
  synergy: number;
  avgEpa: number;
  avgReliability: number;
  avgScore: number;
  expectedScore: number;
  strongestTeam: number | null;
  weakestTeam: number | null;
  bestAutoTeam: number | null;
  bestEndgameTeam: number | null;
  mostReliableTeam: number | null;
  notes: string[];
}

export interface MatchPrediction {
  matchKey: string;
  redWinChance: number;
  blueWinChance: number;
  tieChance: number;
  expectedRed: number;
  expectedBlue: number;
  margin: number;
  /** 0-1 confidence in the prediction, driven by sample size and data coverage. */
  confidence: number;
  explanation: string;
  factors: { label: string; red: number; blue: number; edge: AllianceColor | 'even' }[];
  /** Win chance from the subject team's point of view. */
  ourWinChance: number;
  ourAlliance: AllianceColor;
}

export interface CoachPlan {
  strengths: string[];
  weaknesses: string[];
  risks: string[];
  objectives: string[];
  autoPlan: string[];
  teleopPlan: string[];
  defensePlan: string[];
  endgamePlan: string[];
  roles: { team: number; role: string; rationale: string }[];
  counterStrategies: { target: number; strategy: string }[];
  headline: string;
}

export interface PlayoffOutlook {
  currentRank: number | null;
  projectedRank: number | null;
  bestCaseRank: number | null;
  worstCaseRank: number | null;
  captainProbability: number;
  selectionProbability: number;
  playoffProbability: number;
  finalistProbability: number;
  winProbability: number;
  simulations: number;
  matchesRemaining: number;
  notes: string[];
}

export interface NextMatchBrief {
  match: MatchRecord;
  ourAlliance: AllianceColor;
  ourStation: number;
  scheduledAt: string | null;
  field: string | null;
  partners: TeamDossier[];
  opponents: TeamDossier[];
  prediction: MatchPrediction;
  ourAllianceAnalysis: AllianceAnalysis;
  theirAllianceAnalysis: AllianceAnalysis;
  coach: CoachPlan;
  biggestThreat: TeamDossier | null;
}

export interface EventStatline {
  /** Qualification record only -- this is what the official standings rank on. */
  record: RecordLine;
  /** Playoff record, when the team reached the bracket. */
  playoffRecord: RecordLine | null;
  matchesPlayed: number;
  matchesScheduled: number;
  avgScore: number | null;
  avgOpponentScore: number | null;
  highScore: number | null;
  winRate: number | null;
  rank: number | null;
  rankTrend: number | null;
  rankingPoints: number;
  tieBreaker1: number;
  performanceTrend: 'rising' | 'steady' | 'falling' | 'unknown';
  teamsAtEvent: number;
  qualificationPosition: string;
  allianceSelectionStatus: string;
  playoffStatus: string;
}

/** One scoring record: a single alliance's score in a single match. */
export interface ScoreRecord {
  /** Final score, penalties included -- this is what the scoreboard showed. */
  points: number;
  /** Score with penalties removed: what the robots earned themselves. */
  pointsNoPenalty: number;
  /** Points of the total that came from the opposing alliance's penalties. */
  penaltyPoints: number;
  season: number;
  eventCode: string;
  eventName: string | null;
  eventPlace: string | null;
  eventDate: string | null;
  matchNumber: number;
  level: string | null;
  alliance: AllianceColor;
  teams: number[];
  /** Our team was in the alliance that scored it. */
  byUs: boolean;
  /** Our team was in the match, on either alliance. */
  weWereThere: boolean;
}

/** Our best, the region's best and the world's best, side by side. */
export interface RecordBook {
  season: number;
  /** FTC Scout region code the regional records were taken from. */
  regionCode: string | null;
  regionLabel: string | null;
  /** Our highest score at this event as the scoreboard showed it. */
  teamEventBest: ScoreRecord | null;
  /** Our highest score at this event counting only what the robots earned. */
  teamEventBestEarned: ScoreRecord | null;
  /** Our highest score anywhere this season. */
  teamSeasonBest: ScoreRecord | null;
  /** Our highest score ever, across every season. */
  teamAllTimeBest: ScoreRecord | null;
  regional: ScoreRecord | null;
  regionalWithPenalties: ScoreRecord | null;
  regionalTop: ScoreRecord[];
  world: ScoreRecord | null;
  worldWithPenalties: ScoreRecord | null;
}

export interface PipelineStep {
  id: string;
  label: string;
  status: 'ok' | 'partial' | 'skipped' | 'failed';
  detail: string;
  durationMs: number;
}

export interface ProviderHealth {
  provider: ProviderName;
  available: boolean;
  calls: number;
  failures: number;
  note: string;
}

/** The single payload the Command Center renders from. */
export interface CommandCenter {
  generatedAt: string;
  season: number;
  team: TeamProfile;
  analytics: TeamAnalytics;
  seasonRecord: RecordLine;
  careerRecord: RecordLine;
  event: EventSummary | null;
  statline: EventStatline | null;
  rankings: RankingRow[];
  matches: TeamMatchView[];
  upcoming: TeamMatchView[];
  nextMatch: NextMatchBrief | null;
  dossier: TeamDossier;
  opponentDossiers: TeamDossier[];
  playoff: PlayoffOutlook | null;
  awards: AwardRow[];
  alliances: AllianceSelectionRow[];
  eventHistory: TeamEventPerformance[];
  /** Every event the team has attended, across every season, newest first. */
  careerEvents: {
    summary: EventSummary;
    performance: TeamEventPerformance;
    pending: boolean;
  }[];
  /** Seasons the team has competed in, newest first. */
  seasons: number[];
  records: RecordBook | null;
  pipeline: PipelineStep[];
  providers: ProviderHealth[];
  warnings: string[];
}
