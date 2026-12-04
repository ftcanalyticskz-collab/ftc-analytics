import type { Dict } from './i18n';
import type { MatchScoreDialogLabels } from '@/components/MatchScoreDialog';
import type { ForecastLabels } from '@/components/ForecastPanel';
import type { SimulatorLabels } from '@/components/AllianceSimulator';
import type { EvolutionLabels } from '@/components/TeamEvolution';
import type { AnalysisLabels } from '@/components/PredictionAnalysis';
import type { RecapLabels } from '@/components/SeasonRecapCard';
import type { ScoutingLabels } from '@/components/EventScouting';

/**
 * The popup's wording, gathered in one place.
 *
 * The dialog is a client component and the dictionary is loaded on the server,
 * so the strings cross as a plain object; building it here keeps every caller
 * from repeating the same dozen lines.
 */
export function matchDialogLabels(t: Dict): MatchScoreDialogLabels {
  return {
    title: t.event.breakdownTitle,
    byNumbers: t.event.byNumbers,
    auto: t.event.auto,
    teleop: t.event.teleop,
    endgame: t.event.endgame,
    penalties: t.event.penalties,
    earned: t.event.earnedRow,
    rp: t.event.rpRow,
    total: t.event.finalScore,
    item: t.event.scoreItem,
    red: t.event.redAlliance,
    blue: t.event.blueAlliance,
    fullPage: t.event.openFullPage,
    close: t.event.closeDialog,
    loading: t.event.loadingScore,
    failed: t.event.scoreFailed,
    forecast: forecastLabels(t),
  };
}

/**
 * The forecast panel's wording, from the dictionary.
 *
 * Kept beside the dialog's labels because both cross from server to client the
 * same way, as plain strings rather than the whole dictionary.
 */
export function forecastLabels(t: Dict): ForecastLabels {
  return {
    title: t.predict.title,
    expected: t.predict.expected,
    winChance: t.predict.winChance,
    confidence: t.predict.confidence,
    high: t.predict.high,
    medium: t.predict.medium,
    low: t.predict.low,
    spread: t.predict.spread,
    spreadNote: t.predict.spreadNote,
    method: t.predict.method,
    methodCalibration: t.predict.methodCalibration,
    spreadUnmeasured: t.predict.spreadUnmeasured,
    why: t.predict.why,
    factor: t.predict.factor,
    edge: t.predict.edge,
    even: t.predict.even,
    estimate: t.predict.estimate,
    factors: {
      allianceOpr: t.predict.allianceOpr,
      auto: t.predict.auto,
      teleop: t.predict.teleop,
      endgame: t.predict.endgame,
      recentForm: t.predict.recentForm,
      schedule: t.predict.schedule,
    },
    projected: t.predict.projected,
    penalties: t.predict.penalties,
    penaltyNote: t.predict.penaltyNote,
    insights: t.predict.insights,
    overlap: t.predict.overlap,
    complement: t.predict.complement,
    carry: t.predict.carry,
  };
}

/** The alliance simulator's wording, from the dictionary. */
export function simulatorLabels(t: Dict): SimulatorLabels {
  return {
    title: t.predict.simTitle,
    intro: t.predict.simIntro,
    red: t.predict.simRed,
    blue: t.predict.simBlue,
    pick: t.predict.simPick,
    slot: t.predict.simSlot,
    clear: t.predict.simClear,
    run: t.predict.simRun,
    needTeams: t.predict.simNeedTeams,
    failed: t.predict.simFailed,
    loading: t.event.loadingScore,
    range: t.predict.simRange,
    comparison: t.predict.simComparison,
    explanation: t.predict.simExplanation,
    favoured: t.predict.simFavoured,
    even: t.predict.simEven,
    because: t.predict.simBecause,
    spreadNote: t.predict.simSpreadNote,
    method: t.predict.method,
    methodCalibration: t.predict.methodCalibration,
    lastEvent: t.predict.simLastEvent,
    atEvent: t.predict.simAtEvent,
    recent: t.predict.simRecent,
    favourites: t.predict.simFavourites,
    noFavourites: t.predict.simNoFavourites,
    history: t.predict.simHistory,
    historyEmpty: t.predict.simHistoryEmpty,
    historyOpen: t.predict.simHistoryOpen,
    historyClear: t.predict.simHistoryClear,
    share: t.predict.simShare,
    shared: t.predict.simShared,
    winChance: t.predict.winChance,
    expected: t.predict.expected,
    rows: {
      opr: t.predict.allianceOpr,
      auto: t.predict.auto,
      teleop: t.predict.teleop,
      endgame: t.predict.endgame,
      form: t.predict.recentForm,
      schedule: t.predict.schedule,
    },
    reasons: {
      opr: t.predict.reasonOpr,
      auto: t.predict.reasonAuto,
      teleop: t.predict.reasonTeleop,
      endgame: t.predict.reasonEndgame,
      form: t.predict.reasonForm,
      schedule: t.predict.reasonSchedule,
      lastEvent: t.predict.reasonLastEvent,
    },
    analysis: analysisLabels(t),
  };
}

/** The evolution dashboard's wording, from the dictionary. */
export function evolutionLabels(t: Dict): EvolutionLabels {
  return {
    title: t.predict.evoTitle,
    yoyTitle: t.predict.evoYoyTitle,
    yoySub: t.predict.evoYoySub,
    oprTitle: t.predict.evoOprTitle,
    rankTitle: t.predict.evoRankTitle,
    rankSub: t.predict.evoRankSub,
    awardsTitle: t.predict.evoAwardsTitle,
    tableTitle: t.predict.evoTableTitle,
    summaryTitle: t.predict.evoSummaryTitle,
    noData: t.predict.evoNoData,
    noHistory: t.predict.evoNoHistory,
    columns: {
      season: t.predict.colSeason,
      world: t.predict.colWorld,
      country: t.predict.colCountry,
      region: t.predict.colRegion,
      opr: t.predict.colOpr,
      winRate: t.predict.colWinRate,
      events: t.predict.colEvents,
      awards: t.predict.colAwards,
      record: t.predict.colRecord,
    },
    insights: {
      firstSeason: t.predict.evoFirstSeason,
      bestSeason: t.predict.evoBestSeason,
      bestOpr: t.predict.evoBestOpr,
      rankMoved: t.predict.evoRankMoved,
      awardsMoved: t.predict.evoAwardsMoved,
      biggestJump: t.predict.evoBiggestJump,
      currentStrongest: t.predict.evoCurrentStrongest,
    },
  };
}

/** The prediction-analysis card's wording, from the dictionary. */
export function analysisLabels(t: Dict): AnalysisLabels {
  return {
    title: t.predict.paTitle,
    confidence: t.predict.paConfidence,
    confidenceNote: t.predict.paConfidenceNote,
    bands: {
      veryHigh: t.predict.paVeryHigh,
      high: t.predict.paHigh,
      medium: t.predict.paMedium,
      low: t.predict.paLow,
      veryLow: t.predict.paVeryLow,
    },
    factors: t.predict.paFactors,
    highlights: t.predict.paHighlights,
    lastEvents: t.predict.paLastEvents,
    breakdown: t.predict.paBreakdown,
    chemistry: t.predict.paChemistry,
    summary: t.predict.paSummary,
    risks: t.predict.paRisks,
    headToHead: t.predict.paHeadToHead,
    impacts: {
      major: t.predict.paMajor,
      strong: t.predict.paStrong,
      moderate: t.predict.paModerate,
      slight: t.predict.paSlight,
    },
    advantage: t.predict.paAdvantage,
    factorNames: {
      opr: t.predict.paFactorOpr,
      auto: t.predict.paFactorAuto,
      teleop: t.predict.paFactorTeleop,
      endgame: t.predict.paFactorEndgame,
      form: t.predict.paFactorForm,
      schedule: t.predict.paFactorSchedule,
      record: t.predict.paFactorRecord,
    },
    highlightNames: {
      oprGap: t.predict.paOprGap,
      teleopGap: t.predict.paTeleopGap,
      topContributor: t.predict.paTopContributor,
      bestAuto: t.predict.paBestAuto,
    },
    playedTogether: t.predict.paPlayedTogether,
    noHistory: t.predict.paNoHistory,
    placement: t.predict.paPlacement,
    projectedFinal: t.predict.paProjectedFinal,
    avgWinRate: t.predict.paAvgWinRate,
    avgPlacement: t.predict.paAvgPlacement,
    combinedOpr: t.predict.paCombinedOpr,
    riskNames: {
      neverPlayed: t.predict.paRiskNeverPlayed,
      smallSample: t.predict.paRiskSmallSample,
      autoVariance: t.predict.paRiskAutoVariance,
      teleopVariance: t.predict.paRiskTeleopVariance,
      closeCall: t.predict.paRiskCloseCall,
      missingData: t.predict.paRiskMissingData,
    },
    summaryLead: t.predict.paSummaryLead,
    summaryEven: t.predict.paSummaryEven,
    summaryGap: t.predict.paSummaryGap,
    summaryEvents: t.predict.paSummaryEvents,
    summaryClose: t.predict.paSummaryClose,
    red: t.predict.simRed,
    blue: t.predict.simBlue,
    auto: t.predict.auto,
    teleop: t.predict.teleop,
    endgame: t.predict.endgame,
    winChance: t.predict.winChance,
    record: t.common.record,
    opr: t.predict.allianceOpr,
    noData: t.predict.evoNoData,
  };
}

/** The season recap card's wording, from the dictionary. */
export function recapLabels(t: Dict): RecapLabels {
  return {
    title: t.predict.recapTitle,
    download: t.predict.recapDownload,
    share: t.predict.recapShare,
    compare: t.predict.recapCompare,
    close: t.predict.recapClose,
    bestEvent: t.predict.recapBestEvent,
    highestOprEvent: t.predict.recapHighestOprEvent,
    bestPartner: t.predict.recapBestPartner,
    mostPlayed: t.predict.recapMostPlayed,
    progression: t.predict.recapProgression,
    points: t.predict.recapPoints,
    bestMatch: t.predict.recapBestMatch,
    versus: t.predict.recapVersus,
    noSeason: t.predict.recapNoSeason,
    copied: t.predict.recapCopied,
    matches: t.predict.recapMatches,
    avgScore: t.predict.recapAvgScore,
    compareWith: t.predict.compareWith,
    auto: t.predict.auto,
    teleop: t.predict.teleop,
    endgame: t.predict.endgame,
    loading: t.event.loadingScore,
    failed: t.event.scoreFailed,
    noData: t.predict.evoNoData,
    opr: t.predict.colOpr,
    world: t.predict.colWorld,
    country: t.predict.colCountry,
    region: t.predict.colRegion,
    winRate: t.predict.colWinRate,
    record: t.predict.colRecord,
    awards: t.predict.colAwards,
    events: t.predict.colEvents,
    season: t.predict.colSeason,
  };
}

/**
 * Подписи четырёх таблиц скаутинга.
 *
 * Переключатель между ними -- на клиенте, поэтому словарь переезжает туда
 * обычным объектом, как и для остальных диалогов на этой странице.
 */
export function scoutingLabels(t: Dict): ScoutingLabels {
  return {
    pre: t.scoutTab.pre,
    qual: t.scoutTab.qual,
    playoff: t.scoutTab.playoff,
    topMatch: t.scoutTab.topMatch,
    note: t.scoutTab.note,
    oprRank: t.scoutTab.oprRank,
    team: t.scoutTab.team,
    predicted: t.scoutTab.predicted,
    predictedHint: t.scoutTab.predictedHint,
    luck: t.scoutTab.luck,
    luckHint: t.scoutTab.luckHint,
    deltaQual: t.scoutTab.deltaQual,
    deltaQualHint: t.scoutTab.deltaQualHint,
    rpRank: t.scoutTab.rpRank,
    from: t.scoutTab.from,
    noPrior: t.scoutTab.noPrior,
    seed: t.scoutTab.seed,
    qualOpr: t.scoutTab.qualOpr,
    playoffOpr: t.scoutTab.playoffOpr,
    individual: t.scoutTab.individual,
    combined: t.scoutTab.combined,
    multiplier: t.scoutTab.multiplier,
    multiplierHint: t.scoutTab.multiplierHint,
    playoffOprHint: t.scoutTab.playoffOprHint,
    record: t.scoutTab.record,
    npPts: t.scoutTab.npPts,
    totalPts: t.scoutTab.totalPts,
    autoPts: t.scoutTab.autoPts,
    telePts: t.scoutTab.telePts,
    match: t.scoutTab.match,
    surrogateNote: t.scoutTab.surrogateNote,
    emptyPre: t.scoutTab.emptyPre,
    emptyPlayoff: t.scoutTab.emptyPlayoff,
    emptyMatches: t.scoutTab.emptyMatches,
  };
}
