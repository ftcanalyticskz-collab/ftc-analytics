/**
 * Localization -- the pure half.
 *
 * This module must stay free of `next/headers`: it is imported by client
 * components (the language toggle), and pulling a server-only API in through
 * that import fails the build. Reading the cookie lives in `i18n.server.ts`.
 *
 * English is the default, because FTC's own terminology, the official event
 * pages and both providers are English -- a team comparing this dashboard
 * against ftcscout.org should see the same words. Russian is a switch away.
 *
 * Scope note: the narrative produced by the analysis engines (the coach's
 * plans, the prediction explanations) is composed in English from measured
 * values and is NOT translated. Those sentences are assembled from dozens of
 * interpolated fragments, and a half-translated plan read 90 seconds before a
 * match is worse than a consistent English one.
 */

export const LANGS = ['en', 'ru'] as const;
export type Lang = (typeof LANGS)[number];

export const LANG_COOKIE = 'ftc_lang';
export const DEFAULT_LANG: Lang = 'en';

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

export const LANG_LABEL: Record<Lang, string> = { en: 'EN', ru: 'RU' };

interface Dict {
  eventAwards: {
    tournamentResults: string;
    winningAlliance: string;
    finalistAlliance: string;
    judgedAwards: string;
  };
  empty: {
    noAwardsTitle: string;
    noAwardsHint: string;
  };
  matches: {
    winShort: string;
    lossShort: string;
    tieShort: string;
    upcomingShort: string;
    seasonTotal: string;
  };
  tabs: {
    overview: string;
    stats: string;
    matches: string;
    awards: string;
    rankings: string;
    insights: string;
    teams: string;
    scouting: string;
    schedule: string;
    location: string;
    worldStanding: string;
    percentile: string;
    oprBreakdown: string;
    notStarted: string;
    noDataYet: string;
  };
  home: {
    searchPlaceholder: string;
    tagline: string;
    examples: string;
    seeAll: string;
    staleNotice: string;
  };
  hub: {
    badge: string;
    subtitle: string;
    publicProfile: string;
    followTitle: string;
    followHint: string;
    followButton: string;
    follow: string;
    followingState: string;
    noAuthNote: string;
    noStorage: string;
    noUpcoming: string;
    noTeam: string;
    addButton: string;
    addPlaceholder: string;
    removeButton: string;
    listFull: string;
    invalidTeam: string;
    saveFailed: string;
    lastAward: string;
    noAwards: string;
    followEvent: string;
    followingEvent: string;
    eventsTitle: string;
    eventsHint: string;
    noEvents: string;
  };
  scouting: {
    subtitle: string;
    howTitle: string;
    how1: string;
    how2: string;
  };
  events: {
    allEvents: string;
    country: string;
    allCountries: string;
    stateRegion: string;
    allStates: string;
    eventType: string;
    allTypes: string;
    groupNonOfficial: string;
    groupOfficial: string;
    groupSocial: string;
    groupOther: string;
    dateColumn: string;
    championship: string;
    searchPlaceholder: string;
    searchClear: string;
    chooseCountry: string;
    noneIn: string;
    noneLiveIn: string;
    scopeLive: string;
    scopeUpcoming: string;
    scopeRecent: string;
    scopeChampionship: string;
    scopeAll: string;
    noneUpcoming: string;
    noneRecent: string;
    noneChampionship: string;
    streamWatch: string;
    streamMissing: string;
    streamMissingBody: string;
  };
  teams: {
    subtitle: string;
    searchPlaceholder: string;
    hint: string;
    topTitle: string;
    topNote: string;
    colRank: string;
    colEvent: string;
    colPlace: string;
    colRegion: string;
    colCountry: string;
    colWorldRank: string;
    region: string;
    allRegions: string;
    page: string;
    prev: string;
    next: string;
    showing: string;
    regionTitle: string;
    repeatRow: string;
  };
  admin: {
    title: string;
    subtitle: string;
    passwordLabel: string;
    enter: string;
    wrongPassword: string;
    notConfigured: string;
    logout: string;
    eventLabel: string;
    eventHint: string;
    load: string;
    streamLabel: string;
    streamHint: string;
    streamClear: string;
    save: string;
    saving: string;
    saved: string;
    saveFailed: string;
    cardsTitle: string;
    cardsHint: string;
    none: string;
    yellow: string;
    red: string;
    noMatches: string;
    openEvent: string;
    /** Подпись у карточки в таблице матчей. */
    cardYellowTitle: string;
    cardRedTitle: string;
  };
  event: {
    watchStream: string;
    recapPng: string;
    watchLive: string;
    colMatch: string;
    /** Расписание матчей команды: когда играет и на каком поле. */
    colWhen: string;
    colField: string;
    scheduleHint: string;
    nextUp: string;
    colResult: string;
    scoreDetail: string;
    scoreItem: string;
    breakdownTitle: string;
    worldRecordMark: string;
    worldRecordPenaltyMark: string;
    autoRecordMark: string;
    teleRecordMark: string;
    endgameRecordMark: string;
    /** Пометка лучшего счёта самого турнира, а не сезона. */
    eventRecordMark: string;
    openFullPage: string;
    closeDialog: string;
    loadingScore: string;
    scoreFailed: string;
    teams: string;
    matches: string;
    avgScore: string;
    latestAnalysis: string;
    scoreByMatch: string;
    atThisEvent: string;
    highestScore: string;
    highestAuto: string;
    rankings: string;
    noRankings: string;
    qualMatches: string;
    playoffMatches: string;
    tabRecap: string;
    eventRank: string;
    eventRp: string;
    eventBest: string;
    seasonBest: string;
    champions: string;
    recapFooter: string;
    /** Вкладка с симулятором и сравнением. */
    toolsTab: string;
    /** Разбор турнира: насколько сильны были соперники в квалификации. */
    schedLabel: string;
    schedEasy: string;
    schedFair: string;
    schedTough: string;
    schedHint: string;
    /** Карьерные рекорды: подсказка на кнопке, ведущей в сам матч. */
    recordOpenMatch: string;
    /** Подпись над расчётом в разборе уже сыгранного матча. */
    byNumbers: string;
    soFar: string;
    world: string;
    rpRank: string;
    avgRp: string;
    avgTotal: string;
    avgTotalPts: string;
    bestQualMatch: string;
    synergy: string;
    alliancePartners: string;
    winShort: string;
    recapShare: string;
    recapShared: string;
    collapseEvent: string;
    expandEvent: string;
    noMatches: string;
    awards: string;
    finalScore: string;
    auto: string;
    teleop: string;
    endgame: string;
    penalties: string;
    redAlliance: string;
    blueAlliance: string;
    backToEvent: string;
    winner: string;
    currentEvent: string;
    latestEvent: string;
    fromOtherSeason: string;
    finalRank: string;
    playoffFinish: string;
    playoffWinner: string;
    playoffFinalist: string;
    playoffRecord: string;
    organization: string;
    school: string;
    rookieYear: string;
    website: string;
    links: string;
    noLinks: string;
    teamRecords: string;
    highestTeleop: string;
    highestEndgame: string;
    mostAwards: string;
    bestPlacement: string;
    worldRecordHolder: string;
    upcomingMatches: string;
    previousMatches: string;
    noTeams: string;
    teamInfo: string;
    earnedRow: string;
    /** Очки рейтинга, заработанные альянсом в этом матче. */
    rpRow: string;
    highestMatchScore: string;
    ofTeamsAtEvent: string;
  };
  nav: {
    tagline: string;
    primary: string;
    openMenu: string;
    smallScreen: string;
    smallScreenHide: string;
    home: string;
    events: string;
    teams: string;
    records: string;
    today: string;
    stories: string;
    predictions: string;
    hub: string;
    mediaHub: string;
    rankFirst: string;
    rankTop5: string;
    rankTop10: string;
    rankTop20: string;
    qualWorlds: string;
    qualPremier: string;
    eventWeight: string;
    eliteTeams: string;
    glowFirst: string;
    glowTop5: string;
    glowTop10: string;
    atWorld: string;
    atWorldLast: string;
    qualWorldsLast: string;
    teamTag: string;
    eventTag: string;
    guide: string;
    matchCalc: string;
    reportProblem: string;
    reportTitle: string;
    reportBody: string;
    teamRating: string;
    compare: string;
    rankedBy: string;
    order: string;
    week: string;
    scouting: string;
    about: string;
    api: string;
    reportIssue: string;
    discord: string;
    documentation: string;
    language: string;
    lightMode: string;
    darkMode: string;
    season: string;
    back: string;
    forward: string;
    searchPlaceholder: string;
    searching: string;
    noResults: string;
    recent: string;
    clear: string;
  };
  common: {
    team: string;
    season: string;
    seasons: string;
    event: string;
    events: string;
    match: string;
    matches: string;
    rank: string;
    record: string;
    noData: string;
    sources: string;
    updated: string;
    us: string;
    open: string;
    driverMode: string;
    newTeam: string;
    backToSearch: string;
    quals: string;
    playoffs: string;
    provisional: string;
    worldwide: string;
    avgScore: string;
    played: string;
    language: string;
  };
  header: {
    powerScore: string;
    opr: string;
    seasonRecord: string;
    careerRecord: string;
    openEvent: string;
    locationUnknown: string;
    rookieYear: string;
    unranked: string;
    ofTeams: string;
    worldRank: string;
    topPercent: string;
  };
  sections: Record<'next' | 'event' | 'strategy' | 'intel' | 'schedule' | 'events' | 'data', { title: string; question: string }>;
  competitions: {
    title: string;
    intro: string;
    seasonLabel: string;
    tournamentsCount: string;
    inQuals: string;
    liveNow: string;
    upcoming: string;
    noStats: string;
    firstPlace: string;
    captainRange: string;
    opened: string;
    colPlace: string;
    colRecord: string;
    colMatches: string;
    colAvg: string;
    colOpr: string;
    empty: string;
  };
  media: {
    links: string;
    title: string;
    note: string;
    close: string;
    all: string;
    reveal: string;
    behindTheBot: string;
    mechanism: string;
    match: string;
    other: string;
    empty: string;
    searchOn: string;
    notConfigured: string;
    watchOn: string;
  };
  predict: {
    title: string;
    tab: string;
    navTitle: string;
    intro: string;
    estimate: string;
    expected: string;
    winChance: string;
    confidence: string;
    high: string;
    medium: string;
    low: string;
    spread: string;
    spreadNote: string;
    spreadUnmeasured: string;
    method: string;
    methodCalibration: string;
    basis: string;
    why: string;
    factor: string;
    allianceOpr: string;
    auto: string;
    teleop: string;
    endgame: string;
    recentForm: string;
    schedule: string;
    edge: string;
    even: string;
    noForecast: string;
    /** Прогноз до первого матча: цифры с прошлых турниров команд. */
    priorBasis: string;
    /** Кнопка под матчем в списке квалов. */
    openForecast: string;
    noUpcoming: string;
    noSchedule: string;
    eventsToday: string;
    simTitle: string;
    simTab: string;
    simIntro: string;
    simRed: string;
    simBlue: string;
    simPick: string;
    simSlot: string;
    simClear: string;
    simRun: string;
    simNeedTeams: string;
    simFailed: string;
    simRange: string;
    simComparison: string;
    simExplanation: string;
    simFavoured: string;
    simEven: string;
    simBecause: string;
    reasonOpr: string;
    reasonAuto: string;
    reasonTeleop: string;
    reasonEndgame: string;
    reasonForm: string;
    reasonSchedule: string;
    reasonLastEvent: string;
    simSpreadNote: string;
    simLastEvent: string;
    simAtEvent: string;
    simRecent: string;
    simFavourites: string;
    simNoFavourites: string;
    simHistory: string;
    simHistoryEmpty: string;
    simHistoryOpen: string;
    simHistoryClear: string;
    paTitle: string;
    paConfidence: string;
    paConfidenceNote: string;
    paVeryHigh: string;
    paHigh: string;
    paMedium: string;
    paLow: string;
    paVeryLow: string;
    paFactors: string;
    paHighlights: string;
    paLastEvents: string;
    paBreakdown: string;
    paChemistry: string;
    paSummary: string;
    paRisks: string;
    paHeadToHead: string;
    paMajor: string;
    paStrong: string;
    paModerate: string;
    paSlight: string;
    paAdvantage: string;
    paFactorOpr: string;
    paFactorAuto: string;
    paFactorTeleop: string;
    paFactorEndgame: string;
    paFactorForm: string;
    paFactorSchedule: string;
    paFactorRecord: string;
    paOprGap: string;
    paTeleopGap: string;
    paTopContributor: string;
    paBestAuto: string;
    paPlayedTogether: string;
    paNoHistory: string;
    paPlacement: string;
    paProjectedFinal: string;
    paAvgWinRate: string;
    paAvgPlacement: string;
    paCombinedOpr: string;
    paRiskNeverPlayed: string;
    paRiskSmallSample: string;
    paRiskAutoVariance: string;
    paRiskTeleopVariance: string;
    paRiskCloseCall: string;
    paRiskMissingData: string;
    paSummaryLead: string;
    paSummaryEven: string;
    paSummaryGap: string;
    paSummaryEvents: string;
    paSummaryClose: string;
    evoTitle: string;
    evoYoyTitle: string;
    evoYoySub: string;
    evoOprTitle: string;
    evoRankTitle: string;
    evoRankSub: string;
    evoAwardsTitle: string;
    evoTableTitle: string;
    evoSummaryTitle: string;
    evoNoData: string;
    evoNoHistory: string;
    yoyOpen: string;
    yoyClose: string;
    recapOpen: string;
    evoSubtitle: string;
    insightBestSeason: string;
    insightHighestOpr: string;
    insightCurrentRank: string;
    insightBiggestGain: string;
    insightTrend: string;
    trendImproving: string;
    trendSteady: string;
    trendSlipping: string;
    recapTitle: string;
    recapDownload: string;
    recapShare: string;
    recapCompare: string;
    recapClose: string;
    recapBestEvent: string;
    recapHighestOprEvent: string;
    recapBestPartner: string;
    recapMostPlayed: string;
    recapProgression: string;
    recapPoints: string;
    recapBestMatch: string;
    recapNoSeason: string;
    recapCopied: string;
    recapMatches: string;
    recapAvgScore: string;
    compareWith: string;
    colSeason: string;
    colWorld: string;
    colCountry: string;
    colRegion: string;
    colOpr: string;
    colWinRate: string;
    colEvents: string;
    colAwards: string;
    colRecord: string;
    evoFirstSeason: string;
    evoBestSeason: string;
    evoBestOpr: string;
    evoRankMoved: string;
    evoAwardsMoved: string;
    evoBiggestJump: string;
    evoCurrentStrongest: string;
    upcomingTitle: string;
    pickEvent: string;
    showAllEvents: string;
    showVideos: string;
    sumTeamsHere: string;
    sumRegistered: string;
    sumShare: string;
    sumWorldRanked: string;
    sumActiveWorld: string;
    tabQual: string;
    tabPlayoff: string;
    hideVideos: string;
    searchVideos: string;
    videosNote: string;
    hideEvents: string;
    played: string;
    projected: string;
    penalties: string;
    penaltyNote: string;
    insights: string;
    overlap: string;
    complement: string;
    carry: string;
  };
  records: {
    groupScoreboard: string;
    groupScoreboardNote: string;
    groupEarned: string;
    groupEarnedNote: string;
    topMatches: string;
    best: string;
    worst: string;
    headline: string;
    kinds: {
      scoreboard: string;
      np: string;
      auto: string;
      tele: string;
      endgame: string;
      featured: string;
    };
    pickRecord: string;
    hidePicker: string;
    otherRecords: string;
    title: string;
    intro: string;
    earned: string;
    scoreboard: string;
    ourEventBest: string;
    ourEventBestEarned: string;
    ourAllTime: string;
    regional: string;
    regionalScoreboard: string;
    world: string;
    worldScoreboard: string;
    itWasUs: string;
    weWereInMatch: string;
    fromPenalties: string;
    noPenalties: string;
    gapToRegion: string;
    gapToWorld: string;
    weHoldIt: string;
    points: string;
    regionalTop: string;
    allTimeNote: string;
    otherMatchNote: string;
    highlightNote: string;
    unavailable: string;
  };
  glossary: {
    title: string;
    official: string;
    officialNote: string;
    scout: string;
    scoutNote: string;
    derived: string;
    derivedNote: string;
    footer: string;
    terms: { term: string; source: 'official' | 'scout' | 'derived'; what: string }[];
  };
  landing: {
    currentSeason: string;
    gameLabel: string;
    activeTeams: string;
    activeTeamsSub: string;
    matchesPlayed: string;
    matchesPlayedSub: string;
    events: string;
    eventsCompleted: string;
    eventsSub: string;
    latestCompleted: string;
    noneYet: string;
    worldRecords: string;
    topTeams: string;
    seeAllShort: string;
    recordsIntro: string;
    fromPenalties: string;
    earnedWord: string;
    ofMatchTotal: string;
    teams: string;
    event: string;
    match: string;
    date: string;
    highestOpr: string;
    oprMetric: string;
    liveEvents: string;
    noLiveEvents: string;
    recentResults: string;
    upcoming: string;
    noCompleted: string;
    nothingScheduled: string;
    live: string;
    done: string;
    upcomingTag: string;
    watchLive: string;
    topMatches: string;
    colEarned: string;
    colScoreboard: string;
    colAlliance: string;
    colEvent: string;
    colMatch: string;
    noRecords: string;
    officialBadge: string;
  };
  errors: {
    buildFailed: string;
    buildFailedHint: string;
    teamNotFound: string;
    teamNotFoundHint: string;
  };
  guide: {
    theGame: string;
    theField: string;
    plainWords: string;
    fieldExplorer: string;
    askManual: string;
    askManualHint: string;
    askManualTitle: string;
    sections: string;
    askManualAbout: string;
    askManualClose: string;
    currentGame: string;
    manualRevision: string;
    officialRules: string;
    ruleDatabaseTile: string;
    ruleDatabaseSearch: string;
    readManual: string;
    manualTitle: string;
    manualVersion: string;
    manualChoice: string;
    manualHere: string;
    manualAway: string;
    download: string;
    watchKickoff: string;
    kickoffTitle: string;
    fieldTour: string;
    fieldTourTitle: string;
    fieldResources: string;
    fieldResourcesNote: string;
    fieldCad: string;
    model3d: string;
    modelNote: string;
    zoomIn: string;
    zoomOut: string;
    resetView: string;
    timeline: string;
    timelineHint: string;
    scoring: string;
    scoringHint: string;
    rankingPoints: string;
    rankingHint: string;
    ruleDatabase: string;
    ruleDatabaseHint: string;
    ruleIntro: string;
    ruleIntroLink: string;
    ruleIntroTail: string;
    rulePlaceholder: string;
    ruleAll: string;
    ruleGameScope: string;
    ruleFound: string;
    ruleEmpty: string;
    ruleHint: string;
    whatItIs: string;
    howTeamsUse: string;
    whatItScores: string;
    manualRefs: string;
    pickElement: string;
    close: string;
    openManual: string;
    intro: string;
    openNewTab: string;
    otherSeason: string;
    switchSeason: string;
    manualSection: string;
    manualSectionNote: string;
  };
  tour: {
    title: string;
    lead: string;
    sections: { title: string; body: string }[];
    marksTitle: string;
    marksBody: string;
    honest: string;
    close: string;
    never: string;
  };
  compare: {
    title: string;
    intro: string;
    metric: string;
    percentile: string;
    endgame: string;
    record: string;
    winRate: string;
    events: string;
    awards: string;
    add: string;
    remove: string;
    placeholder: string;
    full: string;
    empty: string;
    note: string;
    legend: string;
    derived: string;
  };
  matchCalc: {
    title: string;
    subtitle: string;
    timer: string;
    intro: string;
    start: string;
    pause: string;
    resume: string;
    reset: string;
    sound: string;
    youtube: string;
    phaseIdle: string;
    phaseAuto: string;
    phaseTrans: string;
    phaseTele: string;
    phaseDone: string;
    finalSeconds: string;
    penalty: string;
    penaltyNote: string;
    total: string;
    clear: string;
    source: string;
  };
  advance: {
    title: string;
    note: string;
    empty: string;
    tab: string;
    /** Из чего складываются очки -- подпись под таблицей. */
    scale: string;
    colQual: string;
    colAlliance: string;
    colPlayoff: string;
    colAward: string;
    colTotal: string;
    advancing: string;
    teamsInQual: string;
    highlighted: string;
    /** Те же заголовки колонок, укороченные для узкого экрана. */
    shortQual: string;
    shortAlliance: string;
    shortPlayoff: string;
    shortAward: string;
    shortTotal: string;
  };
  bracket: {
    tab: string;
    title: string;
    note: string;
    winners: string;
    round: string;
    losers: string;
    final: string;
    seed: string;
    fromWon: string;
    fromLost: string;
    alliances: string;
  };
  scoutTab: {
    pre: string;
    qual: string;
    playoff: string;
    topMatch: string;
    note: string;
    oprRank: string;
    team: string;
    predicted: string;
    predictedHint: string;
    deltaPre: string;
    deltaPreHint: string;
    deltaQual: string;
    deltaQualHint: string;
    rpRank: string;
    from: string;
    noPrior: string;
    seed: string;
    qualOpr: string;
    playoffOpr: string;
    individual: string;
    combined: string;
    multiplier: string;
    multiplierHint: string;
    playoffOprHint: string;
    record: string;
    npPts: string;
    totalPts: string;
    autoPts: string;
    telePts: string;
    match: string;
    surrogateNote: string;
    emptyPre: string;
    emptyPlayoff: string;
    emptyMatches: string;
  };
  insights: {
    median: string;
    highestEndgame: string;
    penalised: string;
    penalisedNote: string;
    wherePoints: string;
    endgame: string;
    closest: string;
    widest: string;
    margin: string;
  };
  /**
   * Лента FTC Today и разборы.
   *
   * Фразы здесь намеренно короткие и без подлежащего: запись ленты несёт
   * разобранные поля -- турнир, команды, число, -- а заголовок называет вид
   * события. Собирать из словаря предложение «команды 19163 и 21229 стали
   * альянсом-победителем» значило бы держать в словаре согласование по числу
   * и падежу на двух языках; плашка «Альянс-победитель» с номерами рядом
   * говорит то же и не ломается ни на одной команде, ни на четырёх.
   */
  today: {
    title: string;
    subtitle: string;
    tabAll: string;
    tabLive: string;
    tabPast: string;
    tabFuture: string;
    country: string;
    allCountries: string;
    updated: string;
    updatedNever: string;
    autoNote: string;
    staleNotice: string;
    empty: string;
    emptyHint: string;
    openEvent: string;
    teamsWord: string;
    captainWord: string;
    /** Кнопка, под которой лежат итоги турнира. */
    details: string;
    seeAll: string;
    /** Заголовки по видам записей. */
    liveTitle: string;
    recapTitle: string;
    winnerTitle: string;
    finalistTitle: string;
    inspireTitle: string;
    awardTitle: string;
    finishedTitle: string;
    topScoreTitle: string;
    recordBrokenTitle: string;
    recordStandingTitle: string;
    rankLeaderTitle: string;
    regionGrowthTitle: string;
    teamGrowthTitle: string;
    upcomingTitle: string;
    /** Подписи под заголовком. */
    awardCount: string;
    recordGain: string;
    recordValue: string;
    teamGrowthBody: string;
    regionGrowthBody: string;
    rankLeaderBody: string;
    finishedBody: string;
    topScoreBody: string;
  };
  stories: {
    title: string;
    subtitle: string;
    backToAll: string;
    openStory: string;
    noData: string;
    rowsNote: string;
    method: string;
    place: string;
    subject: string;
    /** Названия, вопросы и способ подсчёта по сюжетам. */
    names: {
      countryStrength: string;
      topAuto: string;
      mostConsistent: string;
      recordBreakers: string;
      rookieWatch: string;
      regionGrowth: string;
      seasonScale: string;
    };
    questions: {
      countryStrength: string;
      topAuto: string;
      mostConsistent: string;
      recordBreakers: string;
      rookieWatch: string;
      regionGrowth: string;
      seasonScale: string;
    };
    methods: {
      countryStrength: string;
      topAuto: string;
      mostConsistent: string;
      recordBreakers: string;
      rookieWatch: string;
      regionGrowth: string;
      seasonScale: string;
    };
    /** Подписи столбцов таблиц. */
    columns: {
      medianOpr: string;
      bestOpr: string;
      rankedTeams: string;
      autoOpr: string;
      npOpr: string;
      autoShare: string;
      consistency: string;
      npAvg: string;
      deviation: string;
      bestMatch: string;
      worldRank: string;
      rookieYear: string;
      gain: string;
      teamsNow: string;
      teamsBefore: string;
      activeTeams: string;
      matchesPlayed: string;
      matchesPerTeam: string;
    };
  };
  footer: {
    official: string;
    analytics: string;
    derivedHere: string;
    generated: string;
    createdBy: string;
    mailTitle: string;
    mailNote: string;
    mailCopy: string;
    mailCopied: string;
    mailApp: string;
    mailGmail: string;
    teamSchool: string;
    teamPlace: string;
    openTeam: string;
    notCommercial: string;
  };
}

const en: Dict = {
  eventAwards: {
    tournamentResults: 'Tournament results',
    winningAlliance: 'Winning Alliance',
    finalistAlliance: 'Finalist Alliance',
    judgedAwards: 'Judged awards',
  },
  empty: {
    noAwardsTitle: 'No awards recorded',
    noAwardsHint: 'Judged awards and alliance results appear here once the event posts them.',
  },
  matches: {
    winShort: 'W',
    lossShort: 'L',
    tieShort: 'T',
    upcomingShort: 'next',
    seasonTotal: 'Season record',
  },
  tabs: {
    overview: 'Overview',
    stats: 'Statistics & OPR',
    matches: 'Matches',
    awards: 'Awards',
    scouting: 'Scouting',
    rankings: 'Ranking',
    insights: 'Insights',
    teams: 'Teams',
    schedule: 'Schedule',
    location: 'Location',
    worldStanding: 'World standing',
    percentile: 'Percentile',
    oprBreakdown: 'OPR breakdown',
    notStarted: 'This event has not started yet. Registered teams and the schedule are below; standings and results appear once matches are played.',
    noDataYet: 'Not published yet.',
  },
  home: {
    searchPlaceholder: 'Search Team Number, Team Name, or Event...',
    tagline: 'Strategy. Practice. Analyze.',
    examples: 'Try',
    seeAll: 'See all',
    staleNotice: 'Season figures could not be loaded just now; the lists below may be incomplete.',
  },
  hub: {
    badge: 'Watchlist',
    subtitle: 'The teams you follow: where each one stands and what it plays next.',
    publicProfile: 'Public profile',
    followTitle: 'Teams you follow',
    followHint: 'Add any team by number to track its event, standing and next match here.',
    followButton: 'Save',
    follow: 'Follow',
    followingState: 'Following',
    noAuthNote:
      'There is no sign-in in this build, so the list is stored against this browser session rather than an account.',
    noStorage: 'No database is configured here, so this list is kept in this browser: it stays on this device and is lost if you clear your cookies.',
    noUpcoming: 'No matches left on the schedule.',
    noTeam: 'Nothing followed yet.',
    addButton: 'Follow',
    addPlaceholder: 'Team number…',
    removeButton: 'Stop following',
    listFull: 'The watchlist is full. Remove a team to add another.',
    invalidTeam: 'Enter a valid team number.',
    saveFailed: 'Could not save that team.',
    lastAward: 'Latest award',
    noAwards: 'No awards on record.',
    followEvent: 'Save event',
    followingEvent: 'Saved',
    eventsTitle: 'Events you saved',
    eventsHint: 'Star an event to keep it here: its rankings, matches and awards stay one tap away.',
    noEvents: 'No saved events yet.',
  },
  scouting: {
    subtitle: 'Turn a printed or photographed match schedule into data.',
    howTitle: 'How it works',
    how1: 'A PDF with a text layer is read exactly; photographs and scans go through OCR, which downloads its language model on first use.',
    how2: 'Every parsed row is cross-checked against the official schedule, so a misread digit or a swapped alliance column is reported rather than silently trusted.',
  },
  events: {
    allEvents: 'All events',
    country: 'Country',
    allCountries: 'All countries',
    stateRegion: 'State / Region',
    allStates: 'All regions',
    eventType: 'Event type',
    allTypes: 'All types',
    groupNonOfficial: 'Non-official events',
    groupOfficial: 'Official events',
    groupSocial: 'Social events',
    groupOther: 'Other',
    dateColumn: 'Date',
    championship: 'Championship',
    searchPlaceholder: 'Event name, code or city...',
    searchClear: 'Clear the search',
    chooseCountry: 'Choose a country first',
    noneIn: 'Nothing here for {place} this season.',
    noneLiveIn: 'Nothing running in {place} today.',
    scopeLive: 'Events happening today',
    scopeUpcoming: 'Events in the next 30 days',
    scopeRecent: 'Events in the last 30 days',
    scopeChampionship: 'State, national and world championships',
    scopeAll: 'All events in the season',
    noneUpcoming: 'Nothing scheduled in the next 30 days.',
    noneRecent: 'Nothing finished in the last 30 days.',
    noneChampionship: 'No championship, premier or World Championship events found.',
    streamWatch: 'Watch the stream',
    streamMissing: 'No stream',
    streamMissingBody: 'The organisers of this event have not published a broadcast, so there is nothing to open. Not every event is streamed.',
  },
  teams: {
    subtitle: 'Search any FTC team by number or name.',
    searchPlaceholder: 'Team number or name…',
    hint: 'Type at least two characters to search.',
    topTitle: 'World rankings',
    topNote: 'Every team’s best event of the season, ranked by the analytics provider. Positions move as more matches are played.',
    colRank: 'Rank at event',
    colEvent: 'Event',
    colPlace: '#',
    colRegion: 'ST/RG',
    colCountry: 'CTRY',
    colWorldRank: 'World rank',
    region: 'Region',
    allRegions: 'All regions',
    page: 'Page',
    prev: 'Previous page',
    next: 'Next page',
    showing: '{from}–{to} of {total}',
    regionTitle: '{region} rankings',
    repeatRow: 'Another event for a team already ranked above — the ranking counts each team once, by its best result.',
  },
  admin: {
    title: 'Admin',
    subtitle: 'Things no provider publishes: the stream link and the cards shown in a match.',
    passwordLabel: 'Password',
    enter: 'Enter',
    wrongPassword: 'Wrong password.',
    notConfigured: 'No admin password is set on this deployment.',
    logout: 'Sign out',
    eventLabel: 'Event code',
    eventHint: 'For example KZASQ1. The event must exist in this season.',
    load: 'Open',
    streamLabel: 'Stream link',
    streamHint: 'Shown on the event page and on the home board. Leave empty to use what the provider published.',
    streamClear: 'Leave empty to remove the link.',
    save: 'Save',
    saving: 'Saving...',
    saved: 'Saved.',
    saveFailed: 'Could not save.',
    cardsTitle: 'Cards',
    cardsHint: 'Neither FTC Events nor FTC Scout publishes cards, so they are entered here and shown beside the team in the match list.',
    none: 'None',
    yellow: 'Yellow',
    red: 'Red',
    noMatches: 'This event has no qualification matches yet.',
    openEvent: 'Open the event',
    cardYellowTitle: 'Yellow card',
    cardRedTitle: 'Red card',
  },
  event: {
    watchStream: 'Watch stream',
    recapPng: 'Analysis',
    watchLive: 'Watch live',
    colMatch: 'Match',
    colWhen: 'When',
    colField: 'Field',
    scheduleHint: 'Posted times shift as the event runs — treat them as the order of play.',
    nextUp: 'Next up',
    colResult: 'Result',
    scoreDetail: 'Score breakdown',
    scoreItem: 'Scoring',
    breakdownTitle: 'Score breakdown',
    worldRecordMark: 'World record',
    worldRecordPenaltyMark: 'World record (with penalties)',
    autoRecordMark: 'Best autonomous of the season',
    teleRecordMark: 'Best TeleOp of the season',
    endgameRecordMark: 'Best endgame of the season',
    eventRecordMark: 'Event high score',
    openFullPage: 'Open the full match page',
    closeDialog: 'Close',
    loadingScore: 'Loading the score...',
    scoreFailed: 'This score could not be loaded.',
    teams: 'Teams',
    matches: 'Matches',
    avgScore: 'Avg match score',
    latestAnalysis: 'How the event went',
    scoreByMatch: 'Score, match by match',
    atThisEvent: 'at this event',
    highestScore: 'Highest score',
    highestAuto: 'Highest auto',
    rankings: 'Rankings',
    noRankings: 'No standings published yet.',
    qualMatches: 'Qualification matches',
    playoffMatches: 'Playoff matches',
    tabRecap: 'Analyze',
    eventRank: 'Rank',
    eventRp: 'RP',
    eventBest: 'Best match',
    seasonBest: 'Season best',
    champions: 'Champions',
    recapFooter: 'Every FTC team and event at FTC Analytics',
    toolsTab: 'Tools',
    schedLabel: 'Schedule',
    schedEasy: 'Easy',
    schedFair: 'Fair',
    schedTough: 'Tough',
    schedHint: 'Opponents averaged {opp} npOPR, your partners {own}.',
    recordOpenMatch: 'Open the match this record was set in',
    byNumbers: 'What the event numbers said about this pairing',
    soFar: 'so far',
    world: 'World',
    rpRank: 'RP rank',
    avgRp: 'avg RP',
    avgTotal: 'avg total',
    avgTotalPts: 'Avg total pts',
    bestQualMatch: 'Best qual match',
    synergy: 'Alliance synergy',
    alliancePartners: 'Alliance partners',
    winShort: 'win',
    recapShare: 'Share',
    recapShared: 'Link copied',
    collapseEvent: 'Hide matches',
    expandEvent: 'Show matches',
    noMatches: 'No matches published yet.',
    awards: 'Awards',
    finalScore: 'Final score',
    auto: 'Autonomous',
    teleop: 'TeleOp',
    endgame: 'Endgame',
    penalties: 'Penalties',
    redAlliance: 'Red alliance',
    blueAlliance: 'Blue alliance',
    backToEvent: 'Back to event',
    winner: 'Winner',
    currentEvent: 'Current event',
    latestEvent: 'Latest event',
    fromOtherSeason: 'From {season}',
    finalRank: 'Final rank',
    playoffFinish: 'Playoff result',
    playoffWinner: 'Winner',
    playoffFinalist: 'Finalist',
    playoffRecord: '{wins}-{losses} in playoffs',
    organization: 'Organization',
    school: 'School',
    rookieYear: 'Rookie year',
    website: 'Website',
    links: 'Links',
    noLinks: 'No website or social account registered with FIRST.',
    teamRecords: 'Career records',
    highestTeleop: 'Highest TeleOp',
    highestEndgame: 'Highest endgame',
    mostAwards: 'Awards won',
    bestPlacement: 'Best placement',
    worldRecordHolder: 'World record holder',
    upcomingMatches: 'Upcoming matches',
    previousMatches: 'Previous matches',
    noTeams: 'No teams listed.',
    teamInfo: 'Team information',
    earnedRow: 'Earned (no penalties)',
    rpRow: 'Ranking points',
    highestMatchScore: 'Highest match score',
    ofTeamsAtEvent: 'of {total} teams',
  },
  nav: {
    tagline: 'Strategy. Practice. Analyze.',
    primary: 'Main navigation',
    openMenu: 'Open menu',
    smallScreen: 'Wide tables scroll sideways here, and the 3D field is a heavy download.',
    smallScreenHide: 'Got it',
    home: 'Home',
    events: 'Events',
    teams: 'Teams',
    records: 'Season Records',
    today: 'FTC Today',
    stories: 'Data Stories',
    predictions: 'Predictions',
    hub: 'Favorites',
    mediaHub: 'Media Hub',
    rankFirst: 'World number one',
    rankTop5: 'Top 5 in the world',
    rankTop10: 'Top 10 in the world',
    rankTop20: 'Top 20 in the world',
    qualWorlds: 'Qualified to the FIRST World Championship',
    qualPremier: 'Competed at a FIRST Premier Event',
    eventWeight: 'Event weight',
    eliteTeams: 'Top 10 teams in the world',
    glowFirst: 'World #1',
    glowTop5: 'Top 5 world',
    glowTop10: 'Top 10 world',
    atWorld: 'Qualified to the World Championship',
    atWorldLast: 'At Worlds in {season}',
    qualWorldsLast: 'Qualified to the FIRST World Championship in {season}',
    teamTag: 'Team',
    eventTag: 'Event',
    guide: 'RoboGame Guide',
    teamRating: 'Team Rating',
    compare: 'Compare',
    rankedBy: 'Ranked by',
    order: 'Order',
    week: 'Season week',
    matchCalc: 'Match timer',
    reportProblem: 'Report a problem',
    reportTitle: 'Report a problem',
    reportBody:
      'Logos, social links and team names are taken from open sources and we do not make them up. To have yours corrected, write from the team’s own account and say which team you are.',
    scouting: 'Scouting',
    about: 'About',
    api: 'API',
    reportIssue: 'Report Issue',
    discord: 'Discord',
    documentation: 'Documentation',
    language: 'Language',
    lightMode: 'Switch to light',
    darkMode: 'Switch to dark',
    season: 'Season',
    back: 'Back',
    forward: 'Forward',
    searchPlaceholder: 'Search teams, events…  (Ctrl+K)',
    searching: 'Searching…',
    noResults: 'Nothing found',
    recent: 'Recent searches',
    clear: 'Clear',
  },
  landing: {
    currentSeason: 'Current season',
    gameLabel: 'game',
    activeTeams: 'Active teams',
    activeTeamsSub: 'registered worldwide',
    matchesPlayed: 'Matches played',
    matchesPlayedSub: 'scored this season',
    events: 'Events',
    eventsCompleted: 'completed',
    eventsSub: 'on the calendar',
    latestCompleted: 'Latest completed event',
    noneYet: 'none yet',
    worldRecords: 'World records',
    topTeams: 'Top teams',
    seeAllShort: 'See all',
    recordsIntro:
      'Scores are shown both as the scoreboard reported them and with the opponent’s penalties removed — FTC keeps records on the penalty-free figure, so the two are not the same achievement.',
    fromPenalties: 'from penalties',
    earnedWord: 'earned',
    ofMatchTotal: 'of {total} in the match',
    teams: 'Teams',
    event: 'Event',
    match: 'Match',
    date: 'Date',
    highestOpr: 'Highest single-event OPR',
    oprMetric: 'OPR, total points',
    liveEvents: 'Live events',
    noLiveEvents: 'Nothing is running at this moment. FTC events are weekend-heavy, so this fills up on competition days.',
    recentResults: 'Recent results',
    upcoming: 'Upcoming',
    noCompleted: 'No completed events yet.',
    nothingScheduled: 'Nothing scheduled.',
    live: 'live',
    done: 'done',
    upcomingTag: 'upcoming',
    watchLive: 'Watch live',
    topMatches: 'Top-scoring matches this season',
    colEarned: 'Earned',
    colScoreboard: 'Scoreboard',
    colAlliance: 'Alliance',
    colEvent: 'Event',
    colMatch: 'Match',
    noRecords: 'No scoring records published for season {season} yet.',
    officialBadge: 'Season data',
  },
  common: {
    team: 'Team',
    season: 'Season',
    seasons: 'season(s)',
    event: 'Event',
    events: 'Events',
    match: 'Match',
    matches: 'matches',
    rank: 'Rank',
    record: 'Record',
    noData: 'no data',
    sources: 'Sources',
    updated: 'updated',
    us: 'us',
    open: 'open',
    driverMode: 'Driver mode',
    newTeam: 'New team',
    backToSearch: 'Back to search',
    quals: 'quals',
    playoffs: 'playoffs',
    provisional: 'provisional',
    worldwide: 'worldwide',
    avgScore: 'avg score',
    played: 'played',
    language: 'Language',
  },
  header: {
    powerScore: 'Power Score',
    opr: 'OPR',
    seasonRecord: 'Season',
    careerRecord: 'Career',
    openEvent: 'Viewing event:',
    locationUnknown: 'Location not published',
    rookieYear: 'rookie',
    unranked: 'unranked',
    ofTeams: 'of',
    worldRank: 'World rank',
    topPercent: 'top {percent}% worldwide',
  },
  sections: {
    next: { title: 'Next match', question: 'Who we play with, against whom, and our chances' },
    event: { title: 'Current event', question: 'Where we stand and how it is going' },
    strategy: { title: 'Strategy', question: 'What to do in the match and where the event is heading' },
    intel: { title: 'Intelligence', question: 'Strengths and weaknesses, ours and our opponents’' },
    schedule: { title: 'Schedule and standings', question: 'Every match at the event and the full ranking' },
    events: { title: 'All competitions', question: 'Every event across every season' },
    data: { title: 'Data', question: 'Where the numbers come from and what loaded' },
  },
  competitions: {
    title: 'All competitions',
    intro: 'Every tournament team {team} has entered. Pick a row to rebuild the whole dashboard around that event.',
    seasonLabel: 'Season',
    tournamentsCount: 'tournament(s)',
    inQuals: 'in qualification',
    liveNow: 'live now',
    upcoming: 'upcoming',
    noStats: 'no data',
    firstPlace: '1st in qualification',
    captainRange: 'captain range',
    opened: 'open',
    colPlace: 'rank',
    colRecord: 'w-l-t',
    colMatches: 'matches',
    colAvg: 'avg',
    colOpr: 'OPR',
    empty: 'No tournaments found for this team.',
  },
  media: {
    links: 'Where to find the team',
    title: 'Media Hub',
    note: 'Found on YouTube by team number and name. Not published by FIRST, and not verified.',
    close: 'Close',
    all: 'All',
    reveal: 'Robot reveals',
    behindTheBot: 'Behind the bot',
    mechanism: 'Mechanisms',
    match: 'Matches',
    other: 'Other',
    empty: 'No videos found for this team yet.',
    searchOn: 'Open on YouTube',
    notConfigured:
      'Video search is not set up on this deployment, so nothing can be listed here. The YouTube link above still works.',
    watchOn: 'Watch on YouTube',
  },
  predict: {
    title: 'Forecast',
    tab: 'Predictions',
    navTitle: 'Predictions',
    intro:
      'An estimate, not a result. The expected score is the sum of each alliance’s penalty-free OPR; the odds come from how far that model has missed at this event so far.',
    estimate: 'Estimate calculated by FTC Analytics from official event data',
    expected: 'Expected score',
    winChance: 'Win chance',
    confidence: 'Confidence',
    high: 'High',
    medium: 'Medium',
    low: 'Low',
    spread: 'Margin error',
    spreadNote: 'measured over {count} played matches at this event',
    spreadUnmeasured: 'not enough played matches here to measure it yet',
    method:
      'Expected points are the sum of the alliance npOPR. The odds are the share of a normal curve: a {margin}-point gap against a ±{spread}-point error.',
    methodCalibration:
      'Checked on 143 played matches across three events: calls in the 80–90% band came in 91% of the time, and nothing was overstated.',
    basis: 'Basis',
    why: 'Why',
    factor: 'Factor',
    allianceOpr: 'Alliance OPR',
    auto: 'Autonomous',
    teleop: 'TeleOp',
    endgame: 'Endgame',
    recentForm: 'Recent form',
    schedule: 'Schedule faced',
    edge: 'Edge',
    even: 'even',
    noForecast: 'No forecast: these teams have no OPR at this event yet.',
    priorBasis: 'Before the event: figures for {teams} come from their previous event.',
    openForecast: 'Forecast',
    noUpcoming: 'No matches left to play here.',
    noSchedule:
      'The schedule for this event has not been published yet. Forecasts appear as soon as the match list is out — usually the day the event starts.',
    eventsToday: 'Events on now',
    simTitle: 'Alliance simulator',
    simTab: 'Simulator',
    simIntro:
      'Pick any four teams and see what this season’s numbers say about that pairing. The teams need not have met: the uncertainty is measured season-wide, over real matches sampled across the whole scoring range.',
    simRed: 'Red alliance',
    simBlue: 'Blue alliance',
    simPick: 'Search a team…',
    simSlot: 'Team',
    simClear: 'Clear',
    simRun: 'Simulate',
    simNeedTeams: 'Pick at least one team on each alliance.',
    simFailed: 'Could not read these teams for this season.',
    simRange: 'Expected range',
    simComparison: 'Statistical comparison',
    simExplanation: 'Why',
    simFavoured: '{alliance} is favoured',
    simEven: 'Too close to call',
    simBecause: 'because',
    reasonOpr: 'its combined OPR is {gap} points higher',
    reasonAuto: 'it scores {gap} more in autonomous',
    reasonTeleop: 'its TeleOp scoring is {gap} points stronger',
    reasonEndgame: 'it takes {gap} more in the endgame',
    reasonForm: 'its recent matches have been {gap} points higher',
    reasonSchedule: 'it has faced opponents {gap} points stronger',
    reasonLastEvent: 'its teams placed {gap} positions higher at their last events',
    simSpreadNote: 'margin error ±{spread}, measured over {count} matches this season',
    simLastEvent: 'Last event',
    simAtEvent: 'At {event}',
    simRecent: 'Recent',
    simFavourites: 'Favourites',
    simNoFavourites: 'Follow a team and it shows up here.',
    simHistory: 'Past predictions',
    simHistoryEmpty: 'Nothing predicted yet.',
    simHistoryOpen: 'Open again',
    simHistoryClear: 'Clear history',
    paTitle: 'Prediction analysis',
    paConfidence: 'Prediction confidence',
    paConfidenceNote:
      'Confidence comes from how far apart the alliances are relative to the model\u2019s measured error, how many matches that error was measured over, and how much the chosen teams have played.',
    paVeryHigh: 'Very high',
    paHigh: 'High',
    paMedium: 'Medium',
    paLow: 'Low',
    paVeryLow: 'Very low',
    paFactors: 'Key factors',
    paHighlights: 'Biggest advantages',
    paLastEvents: 'Last event performance',
    paBreakdown: 'Expected score breakdown',
    paChemistry: 'Alliance chemistry',
    paSummary: 'Prediction summary',
    paRisks: 'Risk factors',
    paHeadToHead: 'Alliance comparison',
    paMajor: 'Major',
    paStrong: 'Strong',
    paModerate: 'Moderate',
    paSlight: 'Slight',
    paAdvantage: 'advantage',
    paFactorOpr: 'Alliance OPR advantage',
    paFactorAuto: 'Autonomous advantage',
    paFactorTeleop: 'TeleOp advantage',
    paFactorEndgame: 'Endgame advantage',
    paFactorForm: 'Better recent form',
    paFactorSchedule: 'Stronger schedule faced',
    paFactorRecord: 'Better season record',
    paOprGap: 'Largest OPR advantage',
    paTeleopGap: 'Largest TeleOp advantage',
    paTopContributor: 'Highest predicted contributor',
    paBestAuto: 'Strongest autonomous team',
    paPlayedTogether: 'Played together',
    paNoHistory: 'Insufficient alliance history.',
    paPlacement: 'Placement',
    paProjectedFinal: 'Projected final',
    paAvgWinRate: 'Average win rate',
    paAvgPlacement: 'Average last placement',
    paCombinedOpr: 'Combined OPR',
    paRiskNeverPlayed: 'These partners have never played a match together.',
    paRiskSmallSample: 'A team on this field has played only {value} matches this season.',
    paRiskAutoVariance: 'Autonomous scores vary widely here (\u00b1{value} points).',
    paRiskTeleopVariance: 'Driver-controlled scores vary widely here (\u00b1{value} points).',
    paRiskCloseCall: 'The alliances are close enough that either could win.',
    paRiskMissingData: 'A team on this field has no published OPR this season.',
    paSummaryLead: 'The simulator favours the {alliance}.',
    paSummaryEven: 'The two alliances are too close to separate.',
    paSummaryGap: 'It holds a {gap}-point OPR advantage and {teleop} points more driver-controlled scoring.',
    paSummaryEvents: 'Its teams averaged #{place} at their most recent events, against #{other}.',
    paSummaryClose: 'The margin is inside the model\u2019s own error, so this is not a comfortable call.',
    evoTitle: 'Team evolution',
    evoYoyTitle: 'Best OPR world rank by season',
    evoYoySub: 'A taller bar is a better placing. A lower percentage means a stronger standing worldwide.',
    evoOprTitle: 'Season OPR progression',
    evoRankTitle: 'World rank progression',
    evoRankSub: 'Drawn upside down, so higher on the chart is a better rank.',
    evoAwardsTitle: 'Awards by season',
    evoTableTitle: 'Season comparison',
    evoSummaryTitle: 'Team growth analysis',
    evoNoData: 'No data',
    evoNoHistory: 'No season history published for this team yet.',
    yoyOpen: 'YoY \u00bb',
    yoyClose: 'Hide \u00bb',
    recapOpen: 'Season Analysis \u00bb',
    evoSubtitle: 'Historical performance across FTC seasons.',
    insightBestSeason: 'Best season',
    insightHighestOpr: 'Highest OPR',
    insightCurrentRank: 'Current world rank',
    insightBiggestGain: 'Largest improvement',
    insightTrend: 'Current trend',
    trendImproving: 'Improving',
    trendSteady: 'Steady',
    trendSlipping: 'Slipping',
    recapTitle: 'Season analysis',
    recapDownload: 'Download PNG',
    recapShare: 'Share',
    recapCompare: 'Compare seasons',
    recapClose: 'Close',
    recapBestEvent: 'Best event',
    recapHighestOprEvent: 'Highest OPR event',
    recapBestPartner: 'Best partner',
    recapMostPlayed: 'Most matches together',
    recapProgression: 'OPR progression',
    recapPoints: 'Total points',
    recapBestMatch: 'Best match score',
    recapNoSeason: 'This team did not compete in this season.',
    recapCopied: 'Link copied',
    recapMatches: 'matches',
    recapAvgScore: 'avg',
    compareWith: 'Compare with',
    colSeason: 'Season',
    colWorld: 'World',
    colCountry: 'Country',
    colRegion: 'Region',
    colOpr: 'OPR',
    colWinRate: 'Win rate',
    colEvents: 'Events',
    colAwards: 'Awards',
    colRecord: 'Record',
    evoFirstSeason: 'First season on record: {season} — {seasons} season(s) competed.',
    evoBestSeason: 'Best season: {season}, ranked #{rank} worldwide ({percent}%).',
    evoBestOpr: 'Highest OPR reached in {season}: {opr}.',
    evoRankMoved: 'World rank went from #{from} in {fromSeason} to #{to} in {toSeason}.',
    evoAwardsMoved: 'Awards went from {from} to {to} by {season}.',
    evoBiggestJump: 'Largest gain between {from} and {to}: {points} percentile points.',
    evoCurrentStrongest: '{season} is the strongest season in this team’s history.',
    upcomingTitle: 'Matches still to play',
    pickEvent: 'Pick an event to forecast its remaining matches.',
    showAllEvents: 'Show all »',
    showVideos: 'Show videos',
    sumTeamsHere: 'Teams with results',
    sumRegistered: 'Teams registered',
    sumShare: 'Share of the ranked field',
    sumWorldRanked: 'Ranked worldwide',
    sumActiveWorld: 'Active teams worldwide',
    tabQual: 'Qualification',
    tabPlayoff: 'Playoff',
    hideVideos: 'Hide videos',
    searchVideos: 'Search videos on YouTube',
    videosNote: 'Found by searching YouTube for this team — not an official list.',
    hideEvents: 'Hide »',
    played: 'This match has been played — the result above is what happened.',
    projected: 'Projected score',
    penalties: 'Penalties',
    penaltyNote: 'penalties are this event’s average per alliance, not a per-team figure',
    insights: 'Alliance make-up',
    overlap: '{teams} both score most in {phase}.',
    complement: '{first} leads in {firstPhase}, {second} in {secondPhase}.',
    carry: '{team} carries {share} of this alliance’s OPR.',
  },
  records: {
    groupScoreboard: 'Scoreboard records',
    groupScoreboardNote: 'The number on the scoreboard, penalties from the other alliance included.',
    groupEarned: 'Earned records',
    groupEarnedNote: 'Points the alliance scored itself, with penalties taken out.',
    topMatches: 'Top matches',
    best: 'Best',
    worst: 'Worst',
    headline: 'Record shown',
    kinds: {
      scoreboard: 'Highest match score (with penalties)',
      np: 'Highest match score (no penalties)',
      auto: 'Highest autonomous score',
      tele: 'Highest TeleOp score',
      endgame: 'Highest endgame score',
      featured: 'Top score',
    },
    pickRecord: 'Open',
    hidePicker: 'Hide',
    otherRecords: 'Other records',
    title: 'Records',
    intro:
      'Every record is shown twice: {earned} — what the robots scored themselves, which is how records are kept — and {scoreboard} — what the scoreboard showed once the opponent’s penalties were added.',
    earned: 'earned',
    scoreboard: 'scoreboard',
    ourEventBest: 'Our best at this event (scoreboard)',
    ourEventBestEarned: 'Our best at this event (earned)',
    ourAllTime: 'Our best ever',
    regional: 'Regional record',
    regionalScoreboard: 'Regional record by scoreboard total',
    world: 'World record',
    worldScoreboard: 'World record by scoreboard total',
    itWasUs: 'that was us',
    weWereInMatch: 'we were in this match',
    fromPenalties: 'pts from opponent penalties',
    noPenalties: 'no penalties',
    gapToRegion: 'To the regional record:',
    gapToWorld: 'To the world record:',
    weHoldIt: 'we hold it',
    points: 'pts',
    regionalTop: 'Regional top',
    allTimeNote:
      'From the per-event maximum, which is published with penalties included; no penalty-free equivalent is available for it.',
    otherMatchNote: 'A different match: this one leads once penalties are counted.',
    highlightNote:
      'Team {team} is marked green when it set the record and scarlet when it was merely on the field for it.',
    unavailable: 'Records unavailable.',
  },
  glossary: {
    title: 'What the numbers mean',
    official: 'official',
    officialNote: 'FTC Events — official FIRST data',
    scout: 'Analytics',
    scoutNote: 'advanced competition analytics',
    derived: 'computed',
    derivedNote: 'calculated by this application',
    footer:
      'Official results are never replaced by analytics: they live in separate fields and come from separate providers. A panel badged “computed” is an estimate, not a figure from the scoring system.',
    terms: [
      { term: 'Rank', source: 'official', what: 'Position in qualification. The top 4 become alliance captains.' },
      { term: 'RP', source: 'official', what: 'Ranking Points per match. A win is 3, a tie 1, plus bonuses for game objectives.' },
      { term: 'W-L-T', source: 'official', what: 'Wins-losses-ties. Always qualification only — that is what the standings rank on.' },
      { term: 'OPR', source: 'scout', what: 'Points this team adds to its alliance on average — the headline strength metric.' },
      { term: 'Auto / TeleOp / Endgame', source: 'scout', what: 'OPR split by match phase: autonomous, driver-controlled, and the final actions.' },
      { term: 'EPA', source: 'derived', what: 'Points above the season median, computed here from OPR.' },
      {
        term: 'Power Score',
        source: 'derived',
        what: '0–100: 30% EPA, 25% win rate, 20% average score, 15% reliability, 10% recent form. 90+ Elite, 80+ Strong, 70+ Competitive, 60+ Average, below that Developing.',
      },
      { term: 'Reliability', source: 'derived', what: 'How repeatable the output is: 100% means the same score every match.' },
      { term: 'Recent form', source: 'derived', what: 'The last 5 matches, weighted toward the newest, adjusted for opponent strength.' },
      { term: 'Threat', source: 'derived', what: 'Opponent danger by Power Score: Critical, High, Moderate, Low, Minimal.' },
      { term: 'Synergy', source: 'derived', what: '0–100: whether the robots cover different phases or duplicate one role.' },
      {
        term: 'Win chance',
        source: 'derived',
        what: 'Probability of winning: summed OPR gives the expected score, reliability gives the spread. Confidence says how much to trust the prediction itself.',
      },
    ],
  },
  errors: {
    buildFailed: 'Could not build the command center',
    buildFailedHint: 'The providers may be rate-limiting. Reload in a minute, or try another team.',
    teamNotFound: 'Team not found',
    teamNotFoundHint:
      'No FTC team with that number exists in the provider databases. Team numbers are 1 to 6 digits, for example 32728.',
  },
  guide: {
    theGame: 'The game',
    theField: 'The field',
    plainWords: 'In plain words',
    fieldExplorer: 'Field explorer',
    askManual: 'Ask the manual',
    askManualHint: 'Ask a question',
    askManualTitle: 'FIRST Competition Manual assistant',
    sections: 'Sections of this guide',
    askManualAbout:
      "FIRST's own assistant answers questions about the Competition Manual. Its answers are not official and do not overrule a referee.",
    askManualClose: 'Close the assistant',
    currentGame: 'Current game',
    manualRevision: 'Manual revision',
    officialRules: 'Official rules',
    ruleDatabaseTile: 'Rule database',
    ruleDatabaseSearch: 'Search',
    readManual: 'Read the manual',
    manualTitle: 'Competition Manual',
    manualVersion: 'Version {version} — published by FIRST',
    manualChoice: 'Read it here, or open it on the FIRST site?',
    manualHere: 'Read it here',
    manualAway: 'Open at FIRST',
    download: 'Download',
    watchKickoff: 'Watch the kickoff',
    kickoffTitle: '{game} season kickoff',
    fieldTour: 'Field tour',
    fieldTourTitle: '{game} field tour',
    fieldResources: 'Field resources',
    fieldResourcesNote: "FIRST's own field documentation",
    fieldCad: 'Field CAD',
    model3d: '3D field model',
    modelNote: 'Drag to turn, scroll to zoom. Converted from the official field CAD.',
    zoomIn: 'Zoom in',
    zoomOut: 'Zoom out',
    resetView: 'Reset the view',
    timeline: 'Match timeline',
    timelineHint: 'How long each part of a match lasts, and what is counted at the end of it.',
    scoring: 'Scoring',
    scoringHint: 'Every way to score a point, and what each is worth in each half of the match.',
    rankingPoints: 'Ranking points',
    rankingHint: 'What moves a team up the standings, beyond simply winning.',
    ruleDatabase: 'Official rule database',
    ruleDatabaseHint: "The rules about the robot, the field and the match, in the manual's own words. Works offline, and gives you something to cite.",
    ruleIntro: "Every rule in the manual's own wording, with its number. Search by number or by words.",
    ruleIntroLink: 'Check for a newer Team Update',
    ruleIntroTail: 'before relying on any of it at an event — updates override the manual.',
    rulePlaceholder: 'Search rules… (e.g. expansion, penalty, G401)',
    ruleAll: 'Everything',
    ruleGameScope: 'Robot game',
    ruleFound: 'rules',
    ruleEmpty: 'Nothing matches.',
    ruleHint: 'Tap a rule to read it in full.',
    whatItIs: 'What it is',
    howTeamsUse: 'How teams use it',
    whatItScores: 'What it scores',
    manualRefs: 'Manual',
    pickElement: 'Pick an element',
    close: 'Close',
    openManual: 'Open the manual',
    intro: '{game} Command Center · {years} — get the rules, find answers, be ready.',
    openNewTab: 'Open in a new tab',
    otherSeason: 'This guide describes {game}, the {years} game. The season selected above is {other}, and its manual is not loaded here — so the scoring, field and rules below are not shown rather than shown wrongly.',
    switchSeason: 'Switch to {years}',
    manualSection: 'Manual section {ref}',
    manualSectionNote: 'this is where the manual describes it in full.',
  },
  tour: {
    title: 'How this site works',
    lead: 'Every team, every event and every match of the FIRST Tech Challenge, from the official sources — plus the analytics built on top of them.',
    sections: [
      {
        title: 'Search',
        body: 'A team number, a team name or an event. It sits at the top of every page, and Ctrl+K opens it from anywhere.',
      },
      {
        title: 'Team Rating',
        body: 'Every team in the world, ranked by OPR — the points a team adds to its alliance. Filter by country and region; open any team for its whole season.',
      },
      {
        title: 'Events',
        body: 'What is running today, what is coming and what has finished. Open one for its schedule, rankings, matches and awards.',
      },
      {
        title: 'Predictions',
        body: 'Put any four teams on a field and see who the season’s numbers favour — with the reasoning and the margin of error. Your picks are remembered.',
      },
      {
        title: 'Season Records',
        body: 'The season’s best scores — total, autonomous, driver-controlled, endgame — shown both as the scoreboard read them and with the opponent’s penalties removed.',
      },
      {
        title: 'RoboGame Guide',
        body: 'This season’s game in plain words: the field as a drawing and as a 3D model you can turn, how points are scored, and 92 rules about the robot and the match in the manual’s own wording.',
      },
      {
        title: 'Favourites',
        body: 'Follow the teams you care about and they come back everywhere — in the pickers, and together on one screen.',
      },
    ],
    marksTitle: 'What the marks mean',
    marksBody: 'A globe means the team reached the World Championship. A glowing number means the world top ten: gold is #1, blue the top five, white the top ten.',
    honest: 'Results come from FIRST. Anything computed here is labelled an estimate and never replaces an official figure.',
    close: 'Start',
    never: 'Do not show again',
  },
  compare: {
    title: 'Team comparison',
    intro: 'Put teams side by side on the figures the ranking is built from.',
    metric: 'Metric',
    percentile: 'Ahead of',
    endgame: 'Endgame OPR',
    record: 'W-L-T',
    winRate: 'Win rate',
    events: 'Events',
    awards: 'Awards',
    add: 'Add',
    remove: 'Remove from the comparison',
    placeholder: 'Team number or name...',
    full: 'Four teams is the limit — remove one to add another',
    empty: 'Add a team to start the comparison.',
    note: 'Every figure here comes from the same place as the ranking —',
    legend: 'The strongest value in each row is highlighted. A row marked ƒ is calculated here, not published by a provider.',
    derived: 'Calculated by FTC Analytics',
  },
  bracket: {
    tab: 'Bracket',
    title: 'Playoff bracket',
    note: 'Alliance seeds come from FIRST. Which half of the bracket a match belongs to is read off the results themselves: an alliance with no losses is still in the upper bracket, one with a loss is in the lower, and a match between the two is the final.',
    winners: 'Upper bracket',
    round: 'Round {round}',
    losers: 'Lower bracket',
    final: 'Final',
    seed: 'Alliance',
    fromWon: 'won match {series}',
    fromLost: 'lost match {series}',
    alliances: '{count} alliances',
  },
  matchCalc: {
    title: 'Match timer & score',
    subtitle: 'Run the match clock and add up the points, side by side.',
    timer: 'Match timer',
    intro:
      'Thirty seconds of autonomous, eight of transition, two minutes driver-controlled — the lengths from section 9 of the manual. The clock face and every cue are the official timer’s own recording, countdown included, so what you hear here is what the field sounds like. If the video cannot load, the digits and our own cues from Table 9-1 take over.',
    start: 'Start',
    pause: 'Pause',
    resume: 'Resume',
    reset: 'Reset',
    sound: 'Sound',
    youtube: 'Watch on YouTube',
    phaseIdle: 'Ready',
    phaseAuto: 'Autonomous',
    phaseTrans: 'Transition',
    phaseTele: 'Driver-controlled',
    phaseDone: 'Match over',
    finalSeconds: 'Final 20 seconds',
    penalty: 'Points from opponent fouls',
    penaltyNote: 'A foul gives the points to the other alliance, so they are added here.',
    total: 'Total',
    clear: 'Clear the score',
    source:
      'Point values are Table 10-2 of the Competition Manual, the same table printed in the game guide. This is a scorekeeping aid, not an official result.',
  },
  advance: {
    title: 'Who advances',
    note: 'Section 4 of the Competition Manual: teams are ranked by the advancement points they earned at this event, and the top ones take the slots the event was allocated. How many slots that is depends on the region; four is the usual number for a qualifier. Teams that already advanced from an earlier event are skipped, which this table cannot know.',
    empty: 'This event has no qualification results yet.',
    tab: 'Advance',
    scale: 'Table 4-1: qualification points follow the manual’s inverse-error-function curve, 16 down to 2 by rank; an alliance lead and the team it drafts both get 21 minus the pick order; 40 / 20 / 10 / 5 for the top four playoff finishes; 60 / 30 / 15 for Inspire and 12 / 6 / 3 for every other judged team award.',
    colQual: 'Qual',
    colAlliance: 'Alliance',
    colPlayoff: 'Playoff',
    colAward: 'Awards',
    colTotal: 'Total',
    advancing: 'advancing',
    teamsInQual: '{count} teams in qualification',
    highlighted: 'highlighted: {count} advance to a higher-level event',
    shortQual: 'QUAL',
    shortAlliance: 'ALLI',
    shortPlayoff: 'PLAY',
    shortAward: 'AWD',
    shortTotal: 'TOT',
  },
  scoutTab: {
    pre: 'Pre-Event',
    qual: 'Qualification',
    playoff: 'Playoff',
    topMatch: 'Top Match',
    note: 'Pre-Event: what each team arrived with, and the rank this schedule gives that strength. Qualification: what they did here, against the same simulation. Playoff: the alliances and how they scored against their combined strength. Top Match: where the points were actually put up.',
    oprRank: 'OPR rank',
    team: 'Team',
    predicted: 'Sim',
    predictedHint: 'The rank this schedule produces when every match is decided by combined OPR. Bonus ranking points are not predicted, so this is a place, not a points total.',
    deltaPre: 'Draw',
    deltaPreHint: 'Rank on strength alone minus rank once the schedule is simulated. Positive means the draw helps this team; negative means it faces the stronger half of the field.',
    deltaQual: 'Swing',
    deltaQualHint: 'Simulated rank minus the rank actually finished. Positive means the team finished above what its OPR and its schedule predicted.',
    rpRank: 'RP rank',
    from: 'From',
    noPrior: '{count} teams have no earlier event this season, so they arrive without a figure.',
    seed: 'Alliance',
    qualOpr: 'Qual OPR',
    playoffOpr: 'Playoff',
    individual: 'Indiv',
    combined: 'Comb',
    multiplier: 'Mult',
    multiplierHint: 'The alliance\u2019s average no-penalty playoff score divided by its combined qualification OPR. Above 1.00 means it scored more in the playoffs than qualification said it would.',
    playoffOprHint: 'An alliance plays every playoff match with the same roster, so a team\u2019s own playoff OPR cannot be separated out. This is its qualification OPR scaled by the alliance multiplier.',
    record: 'W-L',
    npPts: 'npPts',
    totalPts: 'Total',
    autoPts: 'Auto',
    telePts: 'Tele',
    match: 'Match',
    surrogateNote: 'Matches with a surrogate team are left out: a surrogate plays someone else\u2019s match and its points count for no one.',
    emptyPre: 'No teams have been published for this event yet.',
    emptyPlayoff: 'Alliance selections have not been published for this event.',
    emptyMatches: 'No matches have been played yet.',
  },
  insights: {
    median: 'Median score',
    highestEndgame: 'Best endgame',
    penalised: 'Penalised',
    penalisedNote: 'share of alliances that conceded points',
    wherePoints: 'Where the points came from',
    endgame: 'Endgame',
    closest: 'Closest match',
    widest: 'Widest margin',
    margin: 'margin',
  },
  today: {
    title: 'FTC Today',
    subtitle: 'Results, awards, records and upcoming events from FTC competitions worldwide.',
    tabAll: 'Everything',
    tabLive: 'Running now',
    tabPast: 'Results',
    tabFuture: 'Coming up',
    country: 'Country',
    allCountries: 'All countries',
    updated: 'Checked {time}',
    updatedNever: 'First check pending',
    autoNote: 'Assembled automatically from official FIRST data and published analytics. Nothing here is a prediction.',
    staleNotice: 'The data provider did not answer, so this feed is incomplete.',
    empty: 'Nothing to report yet',
    emptyHint: 'No events have finished in this window. Try another country, or the full event list.',
    openEvent: 'Open the event',
    teamsWord: 'teams',
    captainWord: 'Captain',
    details: 'Details',
    seeAll: 'All updates',
    liveTitle: 'Running now',
    recapTitle: 'Event results',
    winnerTitle: 'Winning Alliance',
    finalistTitle: 'Finalist Alliance',
    inspireTitle: 'Inspire Award',
    awardTitle: 'Judged awards',
    finishedTitle: 'Event finished',
    topScoreTitle: 'High score',
    recordBrokenTitle: 'Season record broken',
    recordStandingTitle: 'Season record',
    rankLeaderTitle: 'New world number one',
    regionGrowthTitle: 'Region growing',
    teamGrowthTitle: 'More teams this season',
    upcomingTitle: 'Coming up',
    awardCount: '{count} awards presented',
    recordGain: '{value} points, {gain} above the previous record',
    recordValue: '{value} points',
    teamGrowthBody: '{count} more teams have a published result than at the last check.',
    regionGrowthBody: '{gain} more ranked teams: {before} to {after}.',
    rankLeaderBody: 'Took the top of the world ranking from {previous}.',
    finishedBody: 'Results published; judged awards are not in the data yet.',
    topScoreBody: '{value} points earned, against {opponent}.',
  },
  stories: {
    title: 'Data Stories',
    subtitle: 'What the season data says when you ask it a question. Every figure comes from the official sources.',
    backToAll: 'All stories',
    openStory: 'Read the story',
    noData: 'The data provider did not answer, so this story has nothing to show.',
    rowsNote: 'Top {shown} of {total}',
    method: 'How this is counted',
    place: '#',
    subject: 'Subject',
    names: {
      countryStrength: 'Strongest countries',
      topAuto: 'Autonomous leaders',
      mostConsistent: 'Most consistent teams',
      recordBreakers: 'Highest single matches',
      rookieWatch: 'Best rookies',
      regionGrowth: 'Fastest growing regions',
      seasonScale: 'Season by season',
    },
    questions: {
      countryStrength: 'Which country has the strongest FTC teams?',
      topAuto: 'Who scores the most in autonomous?',
      mostConsistent: 'Which teams put up the same score every match?',
      recordBreakers: 'Who has scored the most in one match?',
      rookieWatch: 'Which first-year teams are already competitive?',
      regionGrowth: 'Where is FTC growing fastest?',
      seasonScale: 'How does this season compare with the previous ones?',
    },
    methods: {
      countryStrength:
        'The median npOPR of a country’s ten strongest teams, taken over the top 1,000 ranked teams of the season. Median rather than mean, because a country with a thousand teams carries a long tail that a country with four does not. Countries with fewer than three ranked teams are left out: one team does not describe a country.',
      topAuto:
        'Autonomous OPR, the points a team contributes during the autonomous period. The share column says how much of a team’s total OPR that is.',
      mostConsistent:
        'One minus the standard deviation of a team’s match score divided by its average, so 100% is a team that scores exactly the same every match. Only teams averaging at least 60% of the season’s best average are compared: a team that reliably scores twenty is consistent, but not an answer to this question.',
      recordBreakers:
        'The highest penalty-free score a team reached in a single match at one event, ranked across the season.',
      rookieWatch:
        'Teams whose first season is this one, ranked by npOPR within the top 1,500 ranked teams.',
      regionGrowth:
        'Teams with a published result this season against last season, by the provider’s regions. These are results, not registrations: a region whose season has not started yet shows as empty, which is the honest answer about its results.',
      seasonScale: 'Active teams and matches played per season, from the provider’s own counters.',
    },
    columns: {
      medianOpr: 'Median npOPR',
      bestOpr: 'Best npOPR',
      rankedTeams: 'Ranked teams',
      autoOpr: 'auOPR',
      npOpr: 'npOPR',
      autoShare: 'Share of total',
      consistency: 'Consistency',
      npAvg: 'npAVG',
      deviation: 'Deviation',
      bestMatch: 'Best match',
      worldRank: 'World rank',
      rookieYear: 'Rookie year',
      gain: 'Added',
      teamsNow: 'This season',
      teamsBefore: 'Last season',
      activeTeams: 'Active teams',
      matchesPlayed: 'Matches played',
      matchesPerTeam: 'Matches per team',
    },
  },
  footer: {
    official: 'Official competition data from',
    analytics: 'Analytics derived from data provided by FIRST',
    derivedHere: 'Statistical metrics are computed from provider data.',
    generated: 'Generated',
    createdBy: 'Created by',
    mailTitle: 'Get in touch',
    mailNote: 'The mail-app button only works if your system has a mail client set up. If nothing happens, copy the address instead.',
    mailCopy: 'Copy address',
    mailCopied: 'Copied',
    mailApp: 'Mail app',
    mailGmail: 'Gmail',
    teamSchool: 'Burabay IT Bil',
    teamPlace: 'Shuchinsk, Kazakhstan',
    openTeam: 'Open the team profile',
    notCommercial: 'This data may not be used for commercial purposes.',
  },
};

const ru: Dict = {
  eventAwards: {
    tournamentResults: 'Результаты турнира',
    winningAlliance: 'Альянс-победитель',
    finalistAlliance: 'Альянс-финалист',
    judgedAwards: 'Судейские награды',
  },
  empty: {
    noAwardsTitle: 'Наград нет',
    noAwardsHint: 'Судейские награды и результаты альянсов появятся здесь, когда их опубликует турнир.',
  },
  matches: {
    winShort: 'П',
    lossShort: 'Пр',
    tieShort: 'Н',
    upcomingShort: 'впереди',
    seasonTotal: 'За сезон',
  },
  tabs: {
    overview: 'Обзор',
    stats: 'Статистика и OPR',
    matches: 'Матчи',
    awards: 'Награды',
    scouting: 'Скаутинг',
    rankings: 'Таблица',
    insights: 'Показатели',
    teams: 'Команды',
    schedule: 'Расписание',
    location: 'Место',
    worldStanding: 'Положение в мире',
    percentile: 'Перцентиль',
    oprBreakdown: 'OPR по фазам',
    notStarted: 'Турнир ещё не начался. Ниже — зарегистрированные команды и расписание; таблица и результаты появятся после первых матчей.',
    noDataYet: 'Ещё не опубликовано.',
  },
  home: {
    searchPlaceholder: 'Номер команды, название или турнир...',
    tagline: 'Strategy. Practice. Analyze.',
    examples: 'Примеры',
    seeAll: 'Все',
    staleNotice: 'Статистику сезона сейчас не удалось загрузить; списки ниже могут быть неполными.',
  },
  hub: {
    badge: 'Избранное',
    subtitle: 'Команды, за которыми вы следите: положение каждой и ближайшие матчи.',
    publicProfile: 'Публичный профиль',
    followTitle: 'Отслеживаемые команды',
    followHint: 'Добавьте любую команду по номеру — здесь будут её турнир, место и следующий матч.',
    followButton: 'Сохранить',
    follow: 'Следить',
    followingState: 'В избранном',
    noAuthNote:
      'В этой сборке нет входа, поэтому список хранится за сессией браузера, а не за аккаунтом.',
    noStorage: 'База данных не подключена, поэтому список хранится в этом браузере: он останется на этом устройстве и пропадёт, если очистить куки.',
    noUpcoming: 'Матчей в расписании больше нет.',
    noTeam: 'Пока никто не отслеживается.',
    addButton: 'Следить',
    addPlaceholder: 'Номер команды…',
    removeButton: 'Убрать из списка',
    listFull: 'Список заполнен. Уберите команду, чтобы добавить другую.',
    invalidTeam: 'Укажите корректный номер команды.',
    saveFailed: 'Не удалось сохранить команду.',
    lastAward: 'Последняя награда',
    noAwards: 'Награды не зафиксированы.',
    followEvent: 'В избранное',
    followingEvent: 'В избранном',
    eventsTitle: 'Избранные турниры',
    eventsHint: 'Отметьте турнир звездой — его таблицы, матчи и награды останутся в одно касание.',
    noEvents: 'Пока ничего не отмечено.',
  },
  scouting: {
    subtitle: 'Превратите распечатанное или сфотографированное расписание в данные.',
    howTitle: 'Как это работает',
    how1: 'PDF с текстовым слоем читается точно; фото и сканы проходят через OCR, который при первом запуске скачивает языковую модель.',
    how2: 'Каждая распознанная строка сверяется с официальным расписанием, поэтому ошибка в цифре или перепутанные альянсы будут показаны, а не приняты на веру.',
  },
  events: {
    allEvents: 'Все турниры',
    country: 'Страна',
    allCountries: 'Все страны',
    stateRegion: 'Регион',
    allStates: 'Все регионы',
    eventType: 'Тип турнира',
    allTypes: 'Все типы',
    groupNonOfficial: 'Неофициальные',
    groupOfficial: 'Официальные',
    groupSocial: 'Прочие мероприятия',
    groupOther: 'Другое',
    dateColumn: 'Дата',
    championship: 'Чемпионаты',
    searchPlaceholder: 'Название, код или город турнира...',
    searchClear: 'Очистить поиск',
    chooseCountry: 'Сначала выберите страну',
    noneIn: 'Для «{place}» в этом сезоне ничего нет.',
    noneLiveIn: 'Сегодня в «{place}» ничего не идёт.',
    scopeLive: 'Турниры, идущие сегодня',
    scopeUpcoming: 'Турниры в ближайшие 30 дней',
    scopeRecent: 'Турниры за последние 30 дней',
    scopeChampionship: 'Региональные, национальные и мировые чемпионаты',
    scopeAll: 'Все турниры сезона',
    noneUpcoming: 'На ближайшие 30 дней ничего не запланировано.',
    noneRecent: 'За последние 30 дней ничего не завершилось.',
    noneChampionship: 'Чемпионатов и премьер-турниров не найдено.',
    streamWatch: 'Смотреть трансляцию',
    streamMissing: 'Трансляции нет',
    streamMissingBody: 'Организаторы этого турнира не публиковали трансляцию, открывать нечего. Турниры транслируют не всегда.',
  },
  teams: {
    subtitle: 'Найдите любую команду FTC по номеру или названию.',
    searchPlaceholder: 'Номер или название команды…',
    hint: 'Введите хотя бы два символа.',
    topTitle: 'Мировой рейтинг',
    topNote: 'Лучший турнир каждой команды за сезон в ранжировании аналитического провайдера. Места меняются по ходу матчей.',
    colRank: 'Место на турнире',
    colEvent: 'Турнир',
    colPlace: '№',
    colRegion: 'Регион',
    colCountry: 'Страна',
    colWorldRank: 'Место в мире',
    region: 'Регион',
    allRegions: 'Все регионы',
    page: 'Страница',
    prev: 'Предыдущая страница',
    next: 'Следующая страница',
    showing: '{from}–{to} из {total}',
    regionTitle: 'Рейтинг: {region}',
    repeatRow: 'Ещё один турнир команды, которая уже есть выше — в рейтинге каждая команда считается один раз, по лучшему результату.',
  },
  admin: {
    title: 'Админка',
    subtitle: 'То, чего не публикует ни один провайдер: ссылка на трансляцию и карточки в матче.',
    passwordLabel: 'Пароль',
    enter: 'Войти',
    wrongPassword: 'Неверный пароль.',
    notConfigured: 'На этом сайте пароль админки не задан.',
    logout: 'Выйти',
    eventLabel: 'Код турнира',
    eventHint: 'Например KZASQ1. Турнир должен быть в этом сезоне.',
    load: 'Открыть',
    streamLabel: 'Ссылка на трансляцию',
    streamHint: 'Показывается на странице турнира и на главной. Пусто -- берётся та, что опубликовал провайдер.',
    streamClear: 'Пустое поле убирает ссылку.',
    save: 'Сохранить',
    saving: 'Сохраняю...',
    saved: 'Сохранено.',
    saveFailed: 'Не удалось сохранить.',
    cardsTitle: 'Карточки',
    cardsHint: 'Ни FTC Events, ни FTC Scout карточки не отдают, поэтому они вводятся здесь и показываются рядом с командой в списке матчей.',
    none: 'Нет',
    yellow: 'Жёлтая',
    red: 'Красная',
    noMatches: 'На этом турнире ещё нет квалификационных матчей.',
    openEvent: 'Открыть турнир',
    cardYellowTitle: 'Жёлтая карточка',
    cardRedTitle: 'Красная карточка',
  },
  event: {
    watchStream: 'Смотреть трансляцию',
    recapPng: 'Анализ',
    watchLive: 'Смотреть эфир',
    colMatch: 'Матч',
    colWhen: 'Когда',
    colField: 'Поле',
    scheduleHint: 'Опубликованное время на турнире сдвигается — это порядок игр, а не точные часы.',
    nextUp: 'Следующий',
    colResult: 'Результат',
    scoreDetail: 'Разбор очков',
    scoreItem: 'Начисление',
    breakdownTitle: 'Разбор счёта',
    worldRecordMark: 'Мировой рекорд',
    worldRecordPenaltyMark: 'Мировой рекорд (со штрафами)',
    autoRecordMark: 'Лучшая автономка сезона',
    teleRecordMark: 'Лучший телеоп сезона',
    endgameRecordMark: 'Лучший эндгейм сезона',
    eventRecordMark: 'Рекорд турнира',
    openFullPage: 'Открыть страницу матча',
    closeDialog: 'Закрыть',
    loadingScore: 'Загружаю счёт...',
    scoreFailed: 'Не удалось загрузить счёт.',
    teams: 'Команд',
    matches: 'Матчей',
    avgScore: 'Ср. счёт матча',
    latestAnalysis: 'Как прошёл турнир',
    scoreByMatch: 'Счёт по матчам',
    atThisEvent: 'на этом турнире',
    highestScore: 'Лучший счёт',
    highestAuto: 'Лучший автоном',
    rankings: 'Турнирная таблица',
    noRankings: 'Таблица ещё не опубликована.',
    qualMatches: 'Квалификационные матчи',
    playoffMatches: 'Матчи плей-офф',
    tabRecap: 'Анализ',
    eventRank: 'Место',
    eventRp: 'RP',
    eventBest: 'Лучший матч',
    seasonBest: 'Лучшее за сезон',
    champions: 'Чемпионы',
    recapFooter: 'Все команды и турниры FTC -- на FTC Analytics',
    toolsTab: 'Инструменты',
    schedLabel: 'Соперники',
    schedEasy: 'Слабые',
    schedFair: 'Ровные',
    schedTough: 'Сильные',
    schedHint: 'У соперников в среднем {opp} npOPR, у партнёров {own}.',
    recordOpenMatch: 'Открыть матч, в котором поставлен рекорд',
    byNumbers: 'Что о паре говорили цифры турнира',
    soFar: 'пока что',
    world: 'Мир',
    rpRank: 'Место по RP',
    avgRp: 'ср. RP',
    avgTotal: 'ср. счёт',
    avgTotalPts: 'Ср. счёт альянса',
    bestQualMatch: 'Лучший матч квалификации',
    synergy: 'Сыгранность альянса',
    alliancePartners: 'Партнёры по альянсу',
    winShort: 'побед',
    recapShare: 'Поделиться',
    recapShared: 'Ссылка скопирована',
    collapseEvent: 'Скрыть матчи',
    expandEvent: 'Показать матчи',
    noMatches: 'Матчи ещё не опубликованы.',
    awards: 'Награды',
    finalScore: 'Итоговый счёт',
    auto: 'Автоном',
    teleop: 'Ручное управление',
    endgame: 'Эндгейм',
    penalties: 'Штрафы',
    redAlliance: 'Красный альянс',
    blueAlliance: 'Синий альянс',
    backToEvent: 'К турниру',
    winner: 'Победитель',
    currentEvent: 'Текущий турнир',
    latestEvent: 'Последний турнир',
    fromOtherSeason: 'Из {season}',
    finalRank: 'Итоговое место',
    playoffFinish: 'Результат плей-офф',
    playoffWinner: 'Победитель',
    playoffFinalist: 'Финалист',
    playoffRecord: '{wins}-{losses} в плей-офф',
    organization: 'Организация',
    school: 'Школа',
    rookieYear: 'Первый сезон',
    website: 'Сайт',
    links: 'Ссылки',
    noLinks: 'Команда не указала сайт или соцсеть при регистрации в FIRST.',
    teamRecords: 'Рекорды за всё время',
    highestTeleop: 'Лучший TeleOp',
    highestEndgame: 'Лучший эндгейм',
    mostAwards: 'Наград',
    bestPlacement: 'Лучшее место',
    worldRecordHolder: 'Держатель мирового рекорда',
    upcomingMatches: 'Ближайшие матчи',
    previousMatches: 'Прошедшие матчи',
    noTeams: 'Команды не указаны.',
    teamInfo: 'О команде',
    earnedRow: 'Заработано (без штрафов)',
    rpRow: 'Очки рейтинга',
    highestMatchScore: 'Лучший счёт в матче',
    ofTeamsAtEvent: 'из {total} команд',
  },
  nav: {
    tagline: 'Strategy. Practice. Analyze.',
    primary: 'Основная навигация',
    openMenu: 'Открыть меню',
    smallScreen: 'Широкие таблицы здесь прокручиваются вбок, а 3D-модель поля тяжёлая.',
    smallScreenHide: 'Понятно',
    home: 'Главная',
    events: 'Турниры',
    teams: 'Команды',
    records: 'Рекорды сезона',
    today: 'FTC сегодня',
    stories: 'Разборы',
    predictions: 'Прогнозы',
    hub: 'Избранное',
    mediaHub: 'Медиа',
    rankFirst: 'Первое место в мире',
    rankTop5: 'Топ-5 мира',
    rankTop10: 'Топ-10 мира',
    rankTop20: 'Топ-20 мира',
    qualWorlds: 'Получила квоту на мировой чемпионат FIRST',
    qualPremier: 'Играла на FIRST Premier Event',
    eventWeight: 'Вес турнира',
    eliteTeams: 'Топ-10 команд мира',
    glowFirst: '№1 в мире',
    glowTop5: 'Топ-5 мира',
    glowTop10: 'Топ-10 мира',
    atWorld: 'Получила квоту на мировой чемпионат',
    atWorldLast: 'Была на Worlds в {season}',
    qualWorldsLast: 'Играла на мировом чемпионате FIRST в сезоне {season}',
    teamTag: 'Команда',
    eventTag: 'Турнир',
    guide: 'Гид по игре',
    teamRating: 'Рейтинг команд',
    compare: 'Сравнение',
    rankedBy: 'Ранжировать по',
    order: 'Порядок',
    week: 'Неделя сезона',
    matchCalc: 'Таймер матча',
    reportProblem: 'Сообщить о проблеме',
    reportTitle: 'Сообщить о проблеме',
    reportBody:
      'Логотипы, ссылки на соцсети и названия берутся из открытых источников и не придумываются. Чтобы поправить своё, напишите с аккаунта команды и укажите, какая вы команда.',
    scouting: 'Скаутинг',
    about: 'О проекте',
    api: 'API',
    reportIssue: 'Сообщить об ошибке',
    discord: 'Discord',
    documentation: 'Документация',
    language: 'Язык',
    lightMode: 'Светлая тема',
    darkMode: 'Тёмная тема',
    season: 'Сезон',
    back: 'Назад',
    forward: 'Вперёд',
    searchPlaceholder: 'Поиск команд и турниров…  (Ctrl+K)',
    searching: 'Ищем…',
    noResults: 'Ничего не найдено',
    recent: 'Недавние',
    clear: 'Очистить',
  },
  landing: {
    currentSeason: 'Текущий сезон',
    gameLabel: 'игра',
    activeTeams: 'Активных команд',
    activeTeamsSub: 'зарегистрировано в мире',
    matchesPlayed: 'Сыграно матчей',
    matchesPlayedSub: 'за этот сезон',
    events: 'Турниров',
    eventsCompleted: 'завершено',
    eventsSub: 'в календаре',
    latestCompleted: 'Последний завершённый турнир',
    noneYet: 'пока нет',
    worldRecords: 'Мировые рекорды',
    topTeams: 'Лучшие команды',
    seeAllShort: 'Показать все',
    recordsIntro:
      'Очки показаны и так, как их показало табло, и без штрафов соперника — FTC ведёт рекорды по значению без штрафов, и это разные достижения.',
    fromPenalties: 'от штрафов',
    earnedWord: 'заработано',
    ofMatchTotal: 'из {total} в матче',
    teams: 'Команды',
    event: 'Турнир',
    match: 'Матч',
    date: 'Дата',
    highestOpr: 'Лучший OPR за один турнир',
    oprMetric: 'OPR, всего очков',
    liveEvents: 'Идут сейчас',
    noLiveEvents: 'Сейчас ничего не идёт. Турниры FTC проходят в основном по выходным — в эти дни список заполнится.',
    recentResults: 'Недавние результаты',
    upcoming: 'Ближайшие',
    noCompleted: 'Завершённых турниров пока нет.',
    nothingScheduled: 'Ничего не запланировано.',
    live: 'идёт',
    done: 'сыгран',
    upcomingTag: 'скоро',
    watchLive: 'Смотреть эфир',
    topMatches: 'Самые результативные матчи сезона',
    colEarned: 'Заработано',
    colScoreboard: 'На табло',
    colAlliance: 'Альянс',
    colEvent: 'Турнир',
    colMatch: 'Матч',
    noRecords: 'Рекорды сезона {season} ещё не опубликованы.',
    officialBadge: 'Данные сезона',
  },
  common: {
    team: 'Команда',
    season: 'Сезон',
    seasons: 'сезон(ов)',
    event: 'Турнир',
    events: 'Турниры',
    match: 'Матч',
    matches: 'матчей',
    rank: 'Место',
    record: 'Счёт',
    noData: 'нет данных',
    sources: 'Источники',
    updated: 'обновлено',
    us: 'мы',
    open: 'открыт',
    driverMode: 'Режим пилота',
    newTeam: 'Другая команда',
    backToSearch: 'К поиску',
    quals: 'квалификация',
    playoffs: 'плей-офф',
    provisional: 'предварительно',
    worldwide: 'в мире',
    avgScore: 'ср. очки',
    played: 'сыграно',
    language: 'Язык',
  },
  header: {
    powerScore: 'Power Score',
    opr: 'OPR',
    seasonRecord: 'Сезон',
    careerRecord: 'За карьеру',
    openEvent: 'Открыт турнир:',
    locationUnknown: 'Место не указано',
    rookieYear: 'первый сезон',
    unranked: 'без рейтинга',
    ofTeams: 'из',
    worldRank: 'Место в мире',
    topPercent: 'топ {percent}% в мире',
  },
  sections: {
    next: { title: 'Следующий матч', question: 'С кем играем, против кого и каковы шансы' },
    event: { title: 'Текущий турнир', question: 'Где мы сейчас и как идут дела' },
    strategy: { title: 'Стратегия', question: 'Что делать в матче и куда движется турнир' },
    intel: { title: 'Аналитика', question: 'Сильные и слабые стороны — наши и соперников' },
    schedule: { title: 'Расписание и таблица', question: 'Все матчи турнира и положение команд' },
    events: { title: 'Все соревнования', question: 'История выступлений за все сезоны' },
    data: { title: 'Данные', question: 'Откуда взяты цифры и что загрузилось' },
  },
  competitions: {
    title: 'Все соревнования',
    intro:
      'Каждый турнир, в котором участвовала команда {team}. Нажмите на строку, чтобы весь дашборд пересобрался по этому соревнованию.',
    seasonLabel: 'Сезон',
    tournamentsCount: 'турнир(ов)',
    inQuals: 'в квалификации',
    liveNow: 'идёт сейчас',
    upcoming: 'предстоит',
    noStats: 'нет данных',
    firstPlace: '1-е место в квалификации',
    captainRange: 'капитанская зона',
    opened: 'открыт',
    colPlace: 'место',
    colRecord: 'в-п-н',
    colMatches: 'матчей',
    colAvg: 'ср. очки',
    colOpr: 'OPR',
    empty: 'Для этой команды не найдено ни одного турнира.',
  },
  media: {
    links: 'Где искать команду',
    title: 'Медиа',
    note: 'Найдено на YouTube по номеру и названию команды. Это не данные FIRST и они не проверены.',
    close: 'Закрыть',
    all: 'Все',
    reveal: 'Презентации робота',
    behindTheBot: 'Как устроен робот',
    mechanism: 'Механизмы',
    match: 'Матчи',
    other: 'Другое',
    empty: 'Для этой команды видео пока не нашлось.',
    searchOn: 'Открыть на YouTube',
    notConfigured:
      'Поиск видео на этом развёртывании не настроен, поэтому список пуст. Ссылка на YouTube выше работает.',
    watchOn: 'Смотреть на YouTube',
  },
  predict: {
    title: 'Прогноз',
    tab: 'Прогнозы',
    navTitle: 'Прогнозы',
    intro:
      'Это оценка, а не результат. Ожидаемый счёт — сумма OPR альянса без штрафов; вероятность — из того, насколько эта модель ошибалась на самом турнире.',
    estimate: 'Оценка FTC Analytics по официальным данным турнира',
    expected: 'Ожидаемый счёт',
    winChance: 'Шанс на победу',
    confidence: 'Достоверность',
    high: 'Высокая',
    medium: 'Средняя',
    low: 'Низкая',
    spread: 'Ошибка разницы',
    spreadNote: 'измерена по {count} сыгранным матчам турнира',
    spreadUnmeasured: 'сыграно слишком мало матчей, чтобы её измерить',
    method:
      'Ожидаемые очки — сумма npOPR альянса. Шанс — доля нормальной кривой: разрыв {margin} очк. против ошибки ±{spread}.',
    methodCalibration:
      'Проверено на 143 сыгранных матчах трёх турниров: в полосе 80–90% прогноз сбывался в 91% случаев, завышений не было.',
    basis: 'Основание',
    why: 'Почему',
    factor: 'Фактор',
    allianceOpr: 'OPR альянса',
    auto: 'Автономка',
    teleop: 'Телеоп',
    endgame: 'Эндгейм',
    recentForm: 'Форма',
    schedule: 'Сложность соперников',
    edge: 'Преимущество',
    even: 'ровно',
    noForecast: 'Прогноза нет: у этих команд ещё нет OPR на турнире.',
    priorBasis: 'До начала турнира: цифры команд {teams} взяты с их прошлого турнира.',
    openForecast: 'Прогноз',
    noUpcoming: 'Несыгранных матчей больше нет.',
    noSchedule:
      'Расписание этого турнира ещё не опубликовано. Прогнозы появятся, как только выйдет список матчей — обычно в день начала турнира.',
    eventsToday: 'Турниры сегодня',
    simTitle: 'Симулятор альянсов',
    simTab: 'Симулятор',
    simIntro:
      'Выберите любые четыре команды и посмотрите, что говорят цифры сезона об этой паре. Командам не обязательно встречаться: погрешность измерена по всему сезону, на реальных матчах из всего диапазона результатов.',
    simRed: 'Красный альянс',
    simBlue: 'Синий альянс',
    simPick: 'Найти команду…',
    simSlot: 'Команда',
    simClear: 'Очистить',
    simRun: 'Рассчитать',
    simNeedTeams: 'Выберите хотя бы по одной команде в каждый альянс.',
    simFailed: 'Не удалось прочитать эти команды за этот сезон.',
    simRange: 'Ожидаемый диапазон',
    simComparison: 'Сравнение показателей',
    simExplanation: 'Почему',
    simFavoured: 'Фаворит — {alliance}',
    simEven: 'Слишком близко, чтобы называть фаворита',
    simBecause: 'потому что',
    reasonOpr: 'суммарный OPR выше на {gap}',
    reasonAuto: 'в автономке больше на {gap}',
    reasonTeleop: 'в телеопе сильнее на {gap}',
    reasonEndgame: 'в эндгейме больше на {gap}',
    reasonForm: 'последние матчи результативнее на {gap}',
    reasonSchedule: 'соперники были сильнее на {gap}',
    reasonLastEvent: 'на последних турнирах места выше на {gap}',
    simSpreadNote: 'ошибка разницы ±{spread}, измерена по {count} матчам сезона',
    simLastEvent: 'Последний турнир',
    simAtEvent: 'На турнире {event}',
    simRecent: 'Недавние',
    simFavourites: 'Избранное',
    simNoFavourites: 'Добавьте команду в избранное — она появится здесь.',
    simHistory: 'Прошлые прогнозы',
    simHistoryEmpty: 'Прогнозов пока нет.',
    simHistoryOpen: 'Открыть снова',
    simHistoryClear: 'Очистить историю',
    paTitle: 'Разбор прогноза',
    paConfidence: 'Достоверность прогноза',
    paConfidenceNote:
      'Достоверность складывается из того, насколько альянсы разошлись относительно измеренной ошибки модели, по скольким матчам эта ошибка измерена и сколько сыграли выбранные команды.',
    paVeryHigh: 'Очень высокая',
    paHigh: 'Высокая',
    paMedium: 'Средняя',
    paLow: 'Низкая',
    paVeryLow: 'Очень низкая',
    paFactors: 'Ключевые факторы',
    paHighlights: 'Главные преимущества',
    paLastEvents: 'Последние турниры команд',
    paBreakdown: 'Ожидаемый счёт по фазам',
    paChemistry: 'Сыгранность альянса',
    paSummary: 'Итог прогноза',
    paRisks: 'Факторы риска',
    paHeadToHead: 'Сравнение альянсов',
    paMajor: 'Большое',
    paStrong: 'Сильное',
    paModerate: 'Умеренное',
    paSlight: 'Небольшое',
    paAdvantage: 'преимущество',
    paFactorOpr: 'Преимущество по OPR',
    paFactorAuto: 'Преимущество в автономке',
    paFactorTeleop: 'Преимущество в телеопе',
    paFactorEndgame: 'Преимущество в эндгейме',
    paFactorForm: 'Лучше текущая форма',
    paFactorSchedule: 'Сильнее были соперники',
    paFactorRecord: 'Лучше запись за сезон',
    paOprGap: 'Наибольшее преимущество по OPR',
    paTeleopGap: 'Наибольшее преимущество в телеопе',
    paTopContributor: 'Наибольший вклад',
    paBestAuto: 'Сильнейшая автономка',
    paPlayedTogether: 'Сыграно вместе',
    paNoHistory: 'Недостаточно истории совместных матчей.',
    paPlacement: 'Место',
    paProjectedFinal: 'Ожидаемый итог',
    paAvgWinRate: 'Средний процент побед',
    paAvgPlacement: 'Среднее место на последнем турнире',
    paCombinedOpr: 'Суммарный OPR',
    paRiskNeverPlayed: 'Эти команды ни разу не играли вместе.',
    paRiskSmallSample: 'У одной из команд всего {value} сыгранных матчей за сезон.',
    paRiskAutoVariance: 'Автономка здесь очень нестабильна (±{value} очков).',
    paRiskTeleopVariance: 'Телеоп здесь очень нестабилен (±{value} очков).',
    paRiskCloseCall: 'Альянсы настолько близки, что выиграть может любой.',
    paRiskMissingData: 'У одной из команд нет опубликованного OPR за сезон.',
    paSummaryLead: 'Симулятор отдаёт предпочтение альянсу: {alliance}.',
    paSummaryEven: 'Альянсы слишком близки, чтобы развести их.',
    paSummaryGap: 'Преимущество {gap} очков по OPR и {teleop} очков в телеопе.',
    paSummaryEvents: 'На последних турнирах его команды в среднем заняли #{place} против #{other}.',
    paSummaryClose: 'Разрыв укладывается в собственную ошибку модели, так что уверенным этот прогноз назвать нельзя.',
    evoTitle: 'Развитие команды',
    evoYoyTitle: 'Мировое место по лучшему OPR за сезон',
    evoYoySub: 'Чем выше столбец, тем лучше место. Чем меньше процент, тем сильнее позиция в мире.',
    evoOprTitle: 'Динамика OPR по сезонам',
    evoRankTitle: 'Динамика мирового места',
    evoRankSub: 'График перевёрнут: выше на графике — лучше место.',
    evoAwardsTitle: 'Награды по сезонам',
    evoTableTitle: 'Сравнение сезонов',
    evoSummaryTitle: 'Анализ роста команды',
    evoNoData: 'Нет данных',
    evoNoHistory: 'История сезонов для этой команды пока не опубликована.',
    yoyOpen: 'YoY \u00bb',
    yoyClose: 'Скрыть \u00bb',
    recapOpen: 'Анализ сезона \u00bb',
    evoSubtitle: 'Результаты команды по сезонам FTC.',
    insightBestSeason: 'Лучший сезон',
    insightHighestOpr: 'Максимальный OPR',
    insightCurrentRank: 'Текущее место в мире',
    insightBiggestGain: 'Наибольший рост',
    insightTrend: 'Текущая динамика',
    trendImproving: 'Рост',
    trendSteady: 'Без изменений',
    trendSlipping: 'Спад',
    recapTitle: 'Анализ сезона',
    recapDownload: 'Скачать PNG',
    recapShare: 'Поделиться',
    recapCompare: 'Сравнить сезоны',
    recapClose: 'Закрыть',
    recapBestEvent: 'Лучший турнир',
    recapHighestOprEvent: 'Турнир с лучшим OPR',
    recapBestPartner: 'Лучший партнёр',
    recapMostPlayed: 'Чаще всего вместе',
    recapProgression: 'Динамика OPR',
    recapPoints: 'Всего очков',
    recapBestMatch: 'Лучший счёт в матче',
    recapNoSeason: 'В этом сезоне команда не выступала.',
    recapCopied: 'Ссылка скопирована',
    recapMatches: 'матчей',
    recapAvgScore: 'средний',
    compareWith: 'Сравнить с',
    colSeason: 'Сезон',
    colWorld: 'Мир',
    colCountry: 'Страна',
    colRegion: 'Регион',
    colOpr: 'OPR',
    colWinRate: 'Побед',
    colEvents: 'Турниры',
    colAwards: 'Награды',
    colRecord: 'Запись',
    evoFirstSeason: 'Первый сезон в данных: {season} — сыграно сезонов: {seasons}.',
    evoBestSeason: 'Лучший сезон: {season}, место #{rank} в мире ({percent}%).',
    evoBestOpr: 'Самый высокий OPR — в {season}: {opr}.',
    evoRankMoved: 'Мировое место изменилось с #{from} в {fromSeason} до #{to} в {toSeason}.',
    evoAwardsMoved: 'Наград стало {to} вместо {from} к сезону {season}.',
    evoBiggestJump: 'Самый большой рост между {from} и {to}: {points} процентных пунктов.',
    evoCurrentStrongest: '{season} — сильнейший сезон в истории команды.',
    upcomingTitle: 'Оставшиеся матчи',
    pickEvent: 'Выберите турнир, чтобы увидеть прогноз на его матчи.',
    showAllEvents: 'Показать все »',
    showVideos: 'Показать видео',
    sumTeamsHere: 'Команд с результатами',
    sumRegistered: 'Команд зарегистрировано',
    sumShare: 'Доля в мировом рейтинге',
    sumWorldRanked: 'В мировом рейтинге',
    sumActiveWorld: 'Активных команд в мире',
    tabQual: 'Квалификация',
    tabPlayoff: 'Плей-офф',
    hideVideos: 'Скрыть видео',
    searchVideos: 'Искать видео на YouTube',
    videosNote: 'Найдено поиском по YouTube — это не официальный список.',
    hideEvents: 'Скрыть »',
    played: 'Матч уже сыгран — выше реальный счёт.',
    projected: 'Ожидаемый счёт по фазам',
    penalties: 'Штрафы',
    penaltyNote: 'штрафы — среднее по турниру на альянс, а не по командам',
    insights: 'Состав альянса',
    overlap: '{teams} обе набирают в основном в фазе «{phase}».',
    complement: '{first} сильнее в «{firstPhase}», {second} — в «{secondPhase}».',
    carry: '{team} даёт {share} OPR альянса.',
  },
  records: {
    groupScoreboard: 'Рекорды по табло',
    groupScoreboardNote: 'Число на табло, включая штрафы соперника.',
    groupEarned: 'Рекорды без штрафов',
    groupEarnedNote: 'Очки, которые альянс набрал сам, без штрафов соперника.',
    topMatches: 'Лучшие матчи',
    best: 'Лучшие',
    worst: 'Худшие',
    headline: 'Показать рекорд',
    kinds: {
      scoreboard: 'Лучший счёт матча (со штрафами)',
      np: 'Лучший счёт матча (без штрафов)',
      auto: 'Лучшая автономка',
      tele: 'Лучший телеоп',
      endgame: 'Лучший эндгейм',
      featured: 'Лучший счёт',
    },
    pickRecord: 'Выбрать',
    hidePicker: 'Свернуть',
    otherRecords: 'Остальные рекорды',
    title: 'Рекорды',
    intro:
      'Каждый рекорд показан дважды: {earned} — сколько роботы набрали сами (так рекорды и ведутся), и {scoreboard} — что было на табло с учётом штрафов соперника.',
    earned: 'без штрафов',
    scoreboard: 'со штрафами',
    ourEventBest: 'Наш рекорд на турнире (по табло)',
    ourEventBestEarned: 'Наш рекорд на турнире (заработано)',
    ourAllTime: 'Наш лучший результат за всё время',
    regional: 'Рекорд региона',
    regionalScoreboard: 'Рекорд региона по очкам на табло',
    world: 'Мировой рекорд',
    worldScoreboard: 'Мировой рекорд по очкам на табло',
    itWasUs: 'это мы',
    weWereInMatch: 'мы были в этом матче',
    fromPenalties: 'очк. от штрафов соперника',
    noPenalties: 'штрафов нет',
    gapToRegion: 'До рекорда региона:',
    gapToWorld: 'До мирового рекорда:',
    weHoldIt: 'рекорд наш',
    points: 'очк.',
    regionalTop: 'Топ региона',
    allTimeNote:
      'По максимуму очков за турнир — он публикуется со штрафами, разделённого значения для него нет.',
    otherMatchNote: 'Другой матч: со штрафами сумма выше именно здесь.',
    highlightNote:
      'Команда {team} выделена зелёным, если рекорд поставила она, и жёлтым, если просто была на поле в этом матче.',
    unavailable: 'Рекорды недоступны.',
  },
  glossary: {
    title: 'Что означают цифры',
    official: 'официально',
    officialNote: 'FTC Events — официальные данные FIRST',
    scout: 'Аналитика',
    scoutNote: 'углублённая аналитика соревнований',
    derived: 'расчёт',
    derivedNote: 'вычислено этим приложением',
    footer:
      'Официальные результаты никогда не подменяются аналитикой: они живут в отдельных полях и приходят из разных источников. Если у панели стоит бейдж «расчёт» — это оценка, а не факт из протокола.',
    terms: [
      { term: 'Rank / место', source: 'official', what: 'Место в квалификации. По нему определяются капитаны альянсов — первые 4 команды.' },
      { term: 'RP', source: 'official', what: 'Ranking Points, средние за матч. Победа даёт 3, ничья 1, плюс бонусы за игровые задачи.' },
      { term: 'В-П-Н', source: 'official', what: 'Победы-поражения-ничьи. Везде считается только квалификация — именно по ней строится таблица.' },
      { term: 'OPR', source: 'scout', what: 'Сколько очков команда в среднем добавляет своему альянсу — главная метрика силы.' },
      { term: 'Auto / TeleOp / Endgame', source: 'scout', what: 'OPR по фазам матча: автономный период, ручное управление, финальные действия.' },
      { term: 'EPA', source: 'derived', what: 'Очки сверх медианы сезона, рассчитано здесь из OPR.' },
      {
        term: 'Power Score',
        source: 'derived',
        what: '0–100: 30% EPA, 25% винрейт, 20% средние очки, 15% стабильность, 10% форма. 90+ Elite, 80+ Strong, 70+ Competitive, 60+ Average, ниже — Developing.',
      },
      { term: 'Reliability / стабильность', source: 'derived', what: 'Насколько повторяем результат: 100% — команда каждый матч набирает примерно одинаково.' },
      { term: 'Recent form / форма', source: 'derived', what: 'Последние 5 матчей с весом на свежие, с поправкой на силу соперника.' },
      { term: 'Threat / угроза', source: 'derived', what: 'Опасность соперника по Power Score: Critical, High, Moderate, Low, Minimal.' },
      { term: 'Synergy / синергия', source: 'derived', what: '0–100: дополняют ли роботы друг друга по фазам или дублируют одну и ту же роль.' },
      {
        term: 'Win chance / шанс',
        source: 'derived',
        what: 'Вероятность победы: сумма OPR даёт ожидаемый счёт, стабильность — разброс. Confidence показывает, насколько можно доверять самому прогнозу.',
      },
    ],
  },
  errors: {
    buildFailed: 'Не удалось собрать командный центр',
    buildFailedHint: 'Провайдеры могли временно ограничить запросы. Обновите страницу через минуту или попробуйте другую команду.',
    teamNotFound: 'Команда не найдена',
    teamNotFoundHint:
      'Команды с таким номером нет в базах провайдеров. Номер состоит из 1–6 цифр, например 32728.',
  },
  guide: {
    theGame: 'Игра',
    theField: 'Поле',
    plainWords: 'Простыми словами',
    fieldExplorer: 'Разбор поля',
    askManual: 'Спросить мануал',
    askManualHint: 'Задать вопрос',
    askManualTitle: 'Ассистент по мануалу FIRST',
    sections: 'Разделы гайда',
    askManualAbout:
      'Ассистент самой FIRST отвечает на вопросы по Competition Manual. Его ответы не официальные и не отменяют решение судьи.',
    askManualClose: 'Закрыть ассистента',
    currentGame: 'Текущая игра',
    manualRevision: 'Ревизия мануала',
    officialRules: 'Официальных правил',
    ruleDatabaseTile: 'База правил',
    ruleDatabaseSearch: 'Искать',
    readManual: 'Читать мануал',
    manualTitle: 'Competition Manual',
    manualVersion: 'Версия {version} — издано FIRST',
    manualChoice: 'Читать здесь или открыть на сайте FIRST?',
    manualHere: 'Читать здесь',
    manualAway: 'Открыть на FIRST',
    download: 'Скачать',
    watchKickoff: 'Смотреть кикофф',
    kickoffTitle: 'Кикофф сезона {game}',
    fieldTour: 'Обзор поля',
    fieldTourTitle: 'Обзор поля {game}',
    fieldResources: 'Материалы по полю',
    fieldResourcesNote: 'Документация FIRST по полю',
    fieldCad: 'CAD поля',
    model3d: '3D-модель поля',
    modelNote: 'Тяните, чтобы повернуть, колесо — приближение. Собрано из официального CAD поля.',
    zoomIn: 'Приблизить',
    zoomOut: 'Отдалить',
    resetView: 'Вернуть вид',
    timeline: 'Ход матча',
    timelineHint: 'Сколько длится каждая часть матча и что засчитывается в конце неё.',
    scoring: 'Начисление очков',
    scoringHint: 'Все способы заработать очко и сколько каждый стоит в каждой половине матча.',
    rankingPoints: 'Очки рейтинга',
    rankingHint: 'Что поднимает команду в таблице, помимо простой победы.',
    ruleDatabase: 'База официальных правил',
    ruleDatabaseHint: 'Правила про робота, поле и матч — словами мануала, с номерами. Работает без интернета и даёт то, на что можно сослаться.',
    ruleIntro: 'Все правила дословно из мануала, с номерами. Ищите по номеру или по словам.',
    ruleIntroLink: 'Проверьте, нет ли свежего Team Update',
    ruleIntroTail: 'прежде чем опираться на это на турнире — обновления важнее мануала.',
    rulePlaceholder: 'Поиск по правилам… (например expansion, penalty, G401)',
    ruleAll: 'Всё',
    ruleGameScope: 'Робот и игра',
    ruleFound: 'правил',
    ruleEmpty: 'Ничего не найдено.',
    ruleHint: 'Нажмите на правило, чтобы прочитать целиком.',
    whatItIs: 'Что это',
    howTeamsUse: 'Как этим пользуются',
    whatItScores: 'Сколько приносит',
    manualRefs: 'Мануал',
    pickElement: 'Выберите элемент',
    close: 'Закрыть',
    openManual: 'Открыть мануал',
    intro: '{game} Command Center · {years} — правила, ответы и готовность к турниру.',
    openNewTab: 'Открыть в новой вкладке',
    otherSeason: 'Этот гайд описывает {game}, игру {years}. Сверху выбран сезон {other}, его мануал сюда не загружен — поэтому очки, поле и правила ниже не показаны, а не показаны неверно.',
    switchSeason: 'Перейти к {years}',
    manualSection: 'Раздел мануала {ref}',
    manualSectionNote: 'именно там он описан целиком.',
  },
  tour: {
    title: 'Как работает сайт',
    lead: 'Все команды, турниры и матчи FIRST Tech Challenge из официальных источников — и аналитика поверх них.',
    sections: [
      {
        title: 'Поиск',
        body: 'Номер команды, название или турнир. Строка сверху на каждой странице, а Ctrl+K открывает её откуда угодно.',
      },
      {
        title: 'Рейтинг команд',
        body: 'Все команды мира по OPR — это очки, которые команда добавляет своему альянсу. Фильтры по стране и региону; любая команда открывается со всем сезоном.',
      },
      {
        title: 'Турниры',
        body: 'Что идёт сегодня, что впереди и что уже закончилось. Внутри — расписание, таблица, матчи и награды.',
      },
      {
        title: 'Прогнозы',
        body: 'Поставьте любые четыре команды на поле и смотрите, кому благоволят цифры сезона — с разбором и погрешностью. Выбор запоминается.',
      },
      {
        title: 'Рекорды сезона',
        body: 'Лучшие счёта сезона — общий, автономка, телеоп, эндгейм — и как показало табло, и без штрафов соперника.',
      },
      {
        title: 'Гид по игре',
        body: 'Игра сезона простыми словами: поле чертежом и 3D-моделью, которую можно крутить, начисление очков и 92 правила про робота и матч дословно из мануала.',
      },
      {
        title: 'Избранное',
        body: 'Добавьте команды, за которыми следите — они будут под рукой везде и собраны на одном экране.',
      },
    ],
    marksTitle: 'Что значат значки',
    marksBody: 'Глобус — команда была на чемпионате мира. Светящийся номер — топ-10 мира: золотой это № 1, синий — топ-5, белый — топ-10.',
    honest: 'Результаты берутся у FIRST. Всё, что посчитано здесь, помечено как оценка и никогда не подменяет официальную цифру.',
    close: 'Начать',
    never: 'Больше не показывать',
  },
  compare: {
    title: 'Сравнение команд',
    intro: 'Поставьте команды рядом по тем же цифрам, из которых собран рейтинг.',
    metric: 'Показатель',
    percentile: 'Впереди',
    endgame: 'Эндгейм OPR',
    record: 'П-П-Н',
    winRate: 'Доля побед',
    events: 'Турниры',
    awards: 'Награды',
    add: 'Добавить',
    remove: 'Убрать из сравнения',
    placeholder: 'Номер или название команды...',
    full: 'Четыре команды — предел, уберите одну',
    empty: 'Добавьте команду, чтобы начать сравнение.',
    note: 'Все цифры здесь берутся оттуда же, откуда рейтинг —',
    legend: 'Лучшее значение в строке выделено. Строка со знаком ƒ посчитана нами, а не взята у провайдера.',
    derived: 'Посчитано FTC Analytics',
  },
  bracket: {
    tab: 'Сетка',
    title: 'Сетка плей-офф',
    note: 'Номера альянсов — от FIRST. В какой половине сетки матч, выводится из самих результатов: альянс без поражений ещё в верхней сетке, с поражением — в нижней, а их встреча — финал.',
    winners: 'Верхняя сетка',
    round: 'Круг {round}',
    losers: 'Нижняя сетка',
    final: 'Финал',
    seed: 'Альянс',
    fromWon: 'выиграл матч {series}',
    fromLost: 'проиграл матч {series}',
    alliances: 'альянсов: {count}',
  },
  matchCalc: {
    title: 'Таймер и счёт матча',
    subtitle: 'Время матча и подсчёт очков рядом, на одной странице.',
    timer: 'Таймер матча',
    intro:
      'Тридцать секунд автономки, восемь на паузу, две минуты драйверского периода — длительности из раздела 9 мануала. Циферблат и все сигналы — запись официального таймера, вместе с отсчётом перед стартом: звучит ровно то, что звучит на поле. Если видео не загрузится, включатся цифры и наши сигналы по таблице 9-1.',
    start: 'Старт',
    pause: 'Пауза',
    resume: 'Продолжить',
    reset: 'Сброс',
    sound: 'Звук',
    youtube: 'Смотреть на YouTube',
    phaseIdle: 'Готов',
    phaseAuto: 'Автономка',
    phaseTrans: 'Пауза',
    phaseTele: 'Драйверский период',
    phaseDone: 'Матч окончен',
    finalSeconds: 'Последние 20 секунд',
    penalty: 'Очки со штрафов соперника',
    penaltyNote: 'Штраф отдаёт очки другому альянсу, поэтому они прибавляются здесь.',
    total: 'Итого',
    clear: 'Очистить счёт',
    source:
      'Стоимость действий — таблица 10-2 мануала, та же, что напечатана в гиде по игре. Это помощник для подсчёта, а не официальный результат.',
  },
  advance: {
    title: 'Кто выходит дальше',
    note: 'Раздел 4 мануала: команды выстраиваются по очкам продвижения, набранным на этом турнире, и верхние занимают выделенные ему места. Сколько их — решает регион; для квалификатора обычно четыре. Команды, уже прошедшие с более раннего турнира, пропускаются, а об этом таблица знать не может.',
    empty: 'Результатов квалификации этого турнира ещё нет.',
    tab: 'Дальше',
    scale: 'Таблица 4-1: очки за квалификацию — по кривой из мануала, от 16 до 2 в зависимости от места; капитан альянса и тот, кого он позвал, получают 21 минус номер выбора; 40 / 20 / 10 / 5 за четыре верхние позиции плей-офф; 60 / 30 / 15 за Inspire и 12 / 6 / 3 за каждую другую судейскую командную награду.',
    colQual: 'Квал.',
    colAlliance: 'Альянс',
    colPlayoff: 'Плей-офф',
    colAward: 'Награды',
    colTotal: 'Всего',
    advancing: 'выходят дальше',
    teamsInQual: 'Команд в квалификации: {count}',
    highlighted: 'выделены {count} — они выходят дальше',
    shortQual: 'Квал',
    shortAlliance: 'Альн',
    shortPlayoff: 'П-О',
    shortAward: 'Нагр',
    shortTotal: 'Итог',
  },
  scoutTab: {
    pre: 'До турнира',
    qual: 'Квалификация',
    playoff: 'Плей-офф',
    topMatch: 'Лучшие матчи',
    note: '\u00abДо турнира\u00bb — с чем команды приехали и какое место даёт этой силе расписание. \u00abКвалификация\u00bb — что они показали здесь, против того же расчёта. \u00abПлей-офф\u00bb — альянсы и то, как они сыграли относительно своей суммарной силы. \u00abЛучшие матчи\u00bb — где на турнире набирали.',
    oprRank: 'Место по OPR',
    team: 'Команда',
    predicted: 'Расчёт',
    predictedHint: 'Место, которое даёт это расписание, если каждый матч решает сумма OPR. Бонусные RP не предсказываются, поэтому это место, а не сумма очков.',
    deltaPre: 'Жребий',
    deltaPreHint: 'Место по одной силе минус место после расчёта расписания. Плюс — жребий помогает, минус — попалась сильная половина турнира.',
    deltaQual: 'Отклонение',
    deltaQualHint: 'Расчётное место минус настоящее. Плюс — команда закончила выше, чем давали её OPR и её расписание.',
    rpRank: 'Место по RP',
    from: 'Откуда',
    noPrior: 'У {count} команд в этом сезоне не было турниров раньше — они приехали без цифры.',
    seed: 'Альянс',
    qualOpr: 'OPR квалификации',
    playoffOpr: 'Плей-офф',
    individual: 'Свой',
    combined: 'Сумма',
    multiplier: 'Коэф.',
    multiplierHint: 'Средний счёт альянса в плей-офф без штрафных очков, делённый на суммарный OPR его состава в квалификации. Больше 1,00 — альянс набирал в плей-офф больше, чем обещала квалификация.',
    playoffOprHint: 'Альянс играет весь плей-офф одним составом, поэтому собственный OPR в плей-офф выделить нельзя. Здесь — квалификационный OPR, умноженный на коэффициент альянса.',
    record: 'П-П',
    npPts: 'npОчки',
    totalPts: 'Всего',
    autoPts: 'Авто',
    telePts: 'Телеоп',
    match: 'Матч',
    surrogateNote: 'Матчи с подменной командой не учтены: подмена играет чужой матч, и её очки не идут ни в чей зачёт.',
    emptyPre: 'Состав этого турнира ещё не опубликован.',
    emptyPlayoff: 'Выбор альянсов на этом турнире ещё не опубликован.',
    emptyMatches: 'Матчи ещё не играли.',
  },
  insights: {
    median: 'Медианный счёт',
    highestEndgame: 'Лучший эндгейм',
    penalised: 'Со штрафами',
    penalisedNote: 'доля альянсов, отдавших очки',
    wherePoints: 'Откуда очки',
    endgame: 'Эндгейм',
    closest: 'Самый близкий матч',
    widest: 'Самый разгромный',
    margin: 'разница',
  },
  today: {
    title: 'FTC сегодня',
    subtitle: 'Результаты, награды, рекорды и ближайшие турниры FTC по всему миру.',
    tabAll: 'Всё',
    tabLive: 'Идёт сейчас',
    tabPast: 'Результаты',
    tabFuture: 'Дальше',
    country: 'Страна',
    allCountries: 'Все страны',
    updated: 'Проверено {time}',
    updatedNever: 'Первая проверка ещё не прошла',
    autoNote: 'Собрано автоматически из официальных данных FIRST и опубликованной аналитики. Прогнозов здесь нет.',
    staleNotice: 'Провайдер не ответил, поэтому лента неполная.',
    empty: 'Пока нечего показать',
    emptyHint: 'В этом окне ни один турнир не закончился. Попробуйте другую страну или общий список турниров.',
    openEvent: 'Открыть турнир',
    teamsWord: 'команд',
    captainWord: 'Капитан',
    details: 'Подробности',
    seeAll: 'Все события',
    liveTitle: 'Идёт сейчас',
    recapTitle: 'Итоги турнира',
    winnerTitle: 'Альянс-победитель',
    finalistTitle: 'Альянс-финалист',
    inspireTitle: 'Награда Inspire',
    awardTitle: 'Судейские награды',
    finishedTitle: 'Турнир завершён',
    topScoreTitle: 'Крупный счёт',
    recordBrokenTitle: 'Рекорд сезона побит',
    recordStandingTitle: 'Рекорд сезона',
    rankLeaderTitle: 'Новый лидер мирового рейтинга',
    regionGrowthTitle: 'Регион растёт',
    teamGrowthTitle: 'Команд в сезоне больше',
    upcomingTitle: 'Будет дальше',
    awardCount: 'Вручено наград: {count}',
    recordGain: '{value} очков — на {gain} выше прежнего рекорда',
    recordValue: '{value} очков',
    teamGrowthBody: 'С прошлой проверки результат появился ещё у {count} команд.',
    regionGrowthBody: 'Команд с результатом больше на {gain}: с {before} до {after}.',
    rankLeaderBody: 'Забрала вершину мирового рейтинга у {previous}.',
    finishedBody: 'Результаты опубликованы; судейских наград в данных пока нет.',
    topScoreBody: '{value} очков заработано, у соперника {opponent}.',
  },
  stories: {
    title: 'Разборы',
    subtitle: 'Что данные сезона говорят, если задать им вопрос. Каждое число — из официальных источников.',
    backToAll: 'Все разборы',
    openStory: 'Смотреть разбор',
    noData: 'Провайдер не ответил, и показать в разборе нечего.',
    rowsNote: 'Первые {shown} из {total}',
    method: 'Как это считается',
    place: '№',
    subject: 'Кто',
    names: {
      countryStrength: 'Сильнейшие страны',
      topAuto: 'Лучшие в автономе',
      mostConsistent: 'Самые стабильные',
      recordBreakers: 'Самые крупные матчи',
      rookieWatch: 'Лучшие новички',
      regionGrowth: 'Быстрее всего растут',
      seasonScale: 'Сезон к сезону',
    },
    questions: {
      countryStrength: 'У какой страны самые сильные команды FTC?',
      topAuto: 'Кто больше всех набирает в автономный период?',
      mostConsistent: 'Какие команды набирают одинаково каждый матч?',
      recordBreakers: 'Кто набрал больше всех в одном матче?',
      rookieWatch: 'Какие команды первого года уже конкурентоспособны?',
      regionGrowth: 'Где FTC растёт быстрее всего?',
      seasonScale: 'Насколько этот сезон крупнее предыдущих?',
    },
    methods: {
      countryStrength:
        'Медиана npOPR десяти сильнейших команд страны, считанная по тысяче верхних строк рейтинга сезона. Медиана, а не среднее: у страны с тысячей команд есть длинный хвост, которого нет у страны с четырьмя. Страны меньше чем с тремя командами в сравнение не идут — одна команда не описывает страну.',
      topAuto:
        'OPR автономного периода — очки, которые команда добавляет в автономе. Столбец доли показывает, сколько это от её общего OPR.',
      mostConsistent:
        'Единица минус отношение стандартного отклонения счёта к среднему: 100% — команда, которая каждый матч набирает ровно столько же. Сравниваются только те, чей средний счёт не ниже 60% от лучшего в сезоне: команда, стабильно набирающая двадцать очков, стабильна, но к этому вопросу не относится.',
      recordBreakers:
        'Самый высокий счёт без штрафов, который команда взяла в одном матче на одном турнире, по всему сезону.',
      rookieWatch:
        'Команды, для которых этот сезон — первый, по npOPR в пределах полутора тысяч верхних строк рейтинга.',
      regionGrowth:
        'Команды с опубликованным результатом в этом сезоне против прошлого, по регионам провайдера. Это результаты, а не регистрации: регион, где сезон ещё не начался, выглядит пустым — и это честный ответ про его результаты.',
      seasonScale: 'Активные команды и сыгранные матчи по сезонам, из собственных счётчиков провайдера.',
    },
    columns: {
      medianOpr: 'Медиана npOPR',
      bestOpr: 'Лучший npOPR',
      rankedTeams: 'Команд с результатом',
      autoOpr: 'auOPR',
      npOpr: 'npOPR',
      autoShare: 'Доля от общего',
      consistency: 'Стабильность',
      npAvg: 'npAVG',
      deviation: 'Отклонение',
      bestMatch: 'Лучший матч',
      worldRank: 'Место в мире',
      rookieYear: 'Год дебюта',
      gain: 'Прибавилось',
      teamsNow: 'Этот сезон',
      teamsBefore: 'Прошлый сезон',
      activeTeams: 'Активных команд',
      matchesPlayed: 'Сыграно матчей',
      matchesPerTeam: 'Матчей на команду',
    },
  },
  footer: {
    official: 'Официальные данные соревнований —',
    analytics: 'Аналитика построена на данных FIRST',
    derivedHere: 'Статистические метрики рассчитаны по данным провайдеров.',
    generated: 'Сформировано',
    createdBy: 'Создано командой',
    mailTitle: 'Написать нам',
    mailNote: 'Кнопка «Почтовая программа» работает только если в системе назначена почта. Если ничего не происходит — скопируйте адрес.',
    mailCopy: 'Скопировать адрес',
    mailCopied: 'Скопировано',
    mailApp: 'Почтовая программа',
    mailGmail: 'Gmail',
    teamSchool: 'Burabay IT Bil',
    teamPlace: 'Щучинск, Казахстан',
    openTeam: 'Открыть профиль команды',
    notCommercial: 'Данные нельзя использовать в коммерческих целях.',
  },
};

const DICTS: Record<Lang, Dict> = { en, ru };

export function dict(lang: Lang): Dict {
  return DICTS[lang] ?? DICTS[DEFAULT_LANG];
}

/** Substitute `{name}` placeholders. */
/** "5th" in English, "5-е место" reads wrong in a figure, so RU uses "5-е". */
export function ordinalLabel(value: number | null | undefined, lang: Lang): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const n = Math.round(value);
  if (lang === 'ru') return `${n}-е`;
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => String(values[key] ?? match));
}

export type { Dict };
