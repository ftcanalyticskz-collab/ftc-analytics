/**
 * Localization -- the pure half.
 *
 * This module must stay free of `next/headers`: it is imported by client
 * components (the language toggle), and pulling a server-only API in through
 * that import fails the build. Reading the cookie lives in `i18n.server.ts`.
 *
 * English is the default, because FTC's own terminology, the official event
 * pages and both providers are English -- a team comparing this dashboard
 * against the official FIRST pages should see the same words. Russian is a
 * switch away.
 *
 * Scope note: the narrative produced by the analysis engines (the coach's
 * plans, the prediction explanations) is composed in English from measured
 * values and is NOT translated. Those sentences are assembled from dozens of
 * interpolated fragments, and a half-translated plan read 90 seconds before a
 * match is worse than a consistent English one.
 */

export const LANGS = ['en'] as const;

/**
 * Язык страницы.
 *
 * Отдаётся только английский (`LANGS`), но тип оставлен с русским: по сайту
 * разбросаны ветки `lang === 'ru'`, и выкидывать их из двух десятков страниц
 * ради снятого словаря -- правка больше самой задачи. Ветки просто не
 * срабатывают, а словарь лежит в `parked/i18n-ru.ts`.
 */
export type Lang = 'en' | 'ru';

export const LANG_COOKIE = 'ftc_lang';
export const DEFAULT_LANG: Lang = 'en';

export function isLang(value: unknown): value is Lang {
  return typeof value === 'string' && (LANGS as readonly string[]).includes(value);
}

export const LANG_LABEL: Partial<Record<Lang, string>> = { en: 'EN' };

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
    picks: string;
    schedule: string;
    location: string;
    worldStanding: string;
    percentile: string;
    oprBreakdown: string;
    totalOpr: string;
    totalNp: string;
    noWorldRank: string;
    topShare: string;
    withPenalties: string;
    npNote: string;
    notStarted: string;
    noDataYet: string;
    oprTrendTitle: string;
    oprTrendSub: string;
    scheduleTitle: string;
    scheduleSub: string;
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
    addEventPlaceholder: string;
    invalidEvent: string;
  };
  scouting: {
    subtitle: string;
    howTitle: string;
    how1: string;
    how2: string;
  };
  picks: {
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
  };
  events: {
    allEvents: string;
    country: string;
    allCountries: string;
    stateRegion: string;
    allStates: string;
    eventType: string;
    ratingColumn: string;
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
    scopeCompleted: string;
    scopeFuture: string;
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
    emptyTitle: string;
    emptyHint: string;
    /** Таблица пуста потому, что база не ответила -- а не потому, что сезон молодой. */
    downTitle: string;
    downHint: string;
    emptyAction: string;
    colRank: string;
    colEvent: string;
    colPlace: string;
    colRegion: string;
    colCountry: string;
    colWorldRank: string;
    region: string;
    allRegions: string;
    page: string;
    firstPage: string;
    prev: string;
    next: string;
    lastPage: string;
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
    slotsLabel: string;
    slotsHint: string;
    streamClear: string;
    save: string;
    saving: string;
    saved: string;
    saveFailed: string;
    cardsTitle: string;
    cardsHint: string;
    logosTitle: string;
    logoReviewed: string;
    logoApprove: string;
    none: string;
    yellow: string;
    red: string;
    noMatches: string;
    openEvent: string;
    /** Подпись у карточки в таблице матчей. */
    cardYellowTitle: string;
    cardRedTitle: string;
    todayTitle: string;
    todayHint: string;
    todayEmpty: string;
    streamOn: string;
    healthTitle: string;
    healthHint: string;
    healthDbDown: string;
    healthLastSync: string;
    healthLastAttempt: string;
    healthOk24h: string;
    healthFailed24h: string;
    healthSettled: string;
    healthPending: string;
    healthCache: string;
    healthRecent: string;
    healthNever: string;
    healthNoLogs: string;
  };
  event: {
    watchStream: string;
    eventWebsite: string;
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
    leagueMeetNote: string;
    /** Найти свою команду в таблице рейтинга турнира, не открывая её профиль. */
    findTeam: string;
    findTeamHighlight: string;
    findTeamFilter: string;
    findTeamReset: string;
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
    /** Сезонный максимум поставлен именно на этом турнире. */
    bestSetHere: string;
    world: string;
    rpRank: string;
    /** Место по npOPR среди участников турнира -- рядом с местом по RP. */
    oprRank: string;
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
    home: string;
    events: string;
    teams: string;
    records: string;
    countries: string;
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
    fieldStrength: string;
    eliteTeams: string;
    glowFirst: string;
    glowTop5: string;
    glowTop10: string;
    atWorld: string;
    atWorldLast: string;
    qualWorldsLast: string;
    qualNationals: string;
    atNational: string;
    atNationalLast: string;
    qualNationalsLast: string;
    /** «Advanced to {level}» -- команда заняла место турнира, ведущее дальше. */
    advancedTo: string;
    teamTag: string;
    eventTag: string;
    guide: string;
    matchCalc: string;
    reportProblem: string;
    reportTitle: string;
    reportBody: string;
    /** Кнопка у команды без логотипа и что именно прислать. */
    addLogo: string;
    addLogoBody: string;
    addLogoChoose: string;
    addLogoSend: string;
    addLogoSending: string;
    addLogoSent: string;
    addLogoFailed: string;
    teamRating: string;
    rating: string;
    ratingTabTeam: string;
    ratingTabMatches: string;
    compare: string;
    rankedBy: string;
    order: string;
    week: string;
    scouting: string;
    about: string;
    methodology: string;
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
    teamsUnit: string;
    eventsUnit: string;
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
    /** Плашка на месте недостающего инстаграма команды. */
    addIg: {
      add: string;
      title: string;
      note: string;
      copy: string;
      copied: string;
      mailApp: string;
      gmail: string;
    };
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
    simShare: string;
    simShared: string;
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
    recapVersus: string;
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
    sumWorldTeams: string;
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
  countries: {
    title: string;
    subtitle: string;
    colCountry: string;
    colRanked: string;
    colShare: string;
    colElite: string;
    colEliteHint: string;
    colWorlds: string;
    colWorldsHint: string;
    colNationals: string;
    colNationalsHint: string;
    colEvents: string;
    colEventsHint: string;
    colBest: string;
    colMedian: string;
    colMedianHint: string;
    colQuota: string;
    colQuotaHint: string;
    sumCountries: string;
    sumRanked: string;
    sumCutoff: string;
  };
  tickets: {
    title: string;
    subtitle: string;
    tabNationals: string;
    tabWorlds: string;
    scopeNationals: string;
    scopeWorlds: string;
    colDate: string;
    colEvent: string;
    colState: string;
    colSlot: string;
    colTeam: string;
    colPoints: string;
    colPointsHint: string;
    pointsShort: string;
    oprShort: string;
    sumSlots: string;
    sumSecured: string;
    sumHouston: string;
    tbd: string;
    seat: string;
    seats: string;
    live: string;
    pickRegion: string;
    empty: string;
    assumed: string;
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
    /** Оговорка, когда рекорд посчитан по одному региону, а не по миру. */
    regionalOnly: string;
    typeScope: string;
    tabTopMatches: string;
    tabRegionTeams: string;
    tabRegionMatches: string;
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
    oprPending: string;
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
    exportCsv: string;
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
    /** Показывается вместо таблицы на чемпионатах, пока квота на Хьюстон не надёжна. */
    unavailable: string;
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
    /** Плашка на команде, которая прошла дальше с прошлого турнира. */
    alreadyAdvanced: string;
    /** Куда ведёт продвижение с этого турнира -- подпись рядом с заголовком таблицы. */
    advancesTo: string;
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
    empty: string;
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
    luck: string;
    luckHint: string;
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
    picks: 'Alliance Picks',
    rankings: 'Ranking',
    insights: 'Insights',
    teams: 'Teams',
    schedule: 'Schedule',
    location: 'Location',
    worldStanding: 'World standing',
    percentile: 'Percentile',
    oprBreakdown: 'OPR breakdown',
    totalOpr: 'Total OPR',
    totalNp: 'Total NP',
    noWorldRank: 'No world ranking yet -- this team has no scored match in the season.',
    topShare: 'Top {percent}',
    withPenalties: 'with opponent penalties',
    npNote: 'NP = Autonomous + Teleop + Endgame. Penalty points the opponent gave away are left out, which is why the site ranks by NP; Total OPR is the same figure with them added back.',
    notStarted: 'This event has not started yet. Registered teams and the schedule are below; standings and results appear once matches are played.',
    noDataYet: 'Not published yet.',
    oprTrendTitle: 'Form this season',
    oprTrendSub: 'NP OPR at every event played, in order -- one snapshot says how strong; this says whether it is still rising.',
    scheduleTitle: 'Schedule, this season',
    scheduleSub: 'Across every qualification match this season: opponents faced vs. partners drawn, relative to each event’s own field. Tough means the draw worked against this team; easy means it worked for them.',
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
    noStorage: 'The database is unavailable right now, so this list is kept in this browser: it stays on this device and is lost if you clear your cookies.',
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
    addEventPlaceholder: 'Event name or code…',
    invalidEvent: 'Enter a valid event name or code.',
  },
  scouting: {
    subtitle: 'Turn a printed or photographed match schedule into data.',
    howTitle: 'How it works',
    how1: 'A PDF with a text layer is read exactly; photographs and scans go through OCR, which downloads its language model on first use.',
    how2: 'Every parsed row is cross-checked against the official schedule, so a misread digit or a swapped alliance column is reported rather than silently trusted.',
  },
  picks: {
    intro: 'Who to take next, ranked by the same npOPR the rankings use. Teams already on an alliance are left off.',
    pickYourTeam: 'Your team',
    placeholder: 'Choose your team…',
    team: 'Team',
    auto: 'Auto',
    tele: 'TeleOp',
    record: 'Record',
    rank: '#',
    noTeams: 'Not enough teams at this event yet.',
    carried: 'Rank > own OPR',
    underrated: 'OPR > own rank',
    selectionDone: 'Alliance selection is already over for this event -- {team} is locked in with {partners}.',
  },
  events: {
    allEvents: 'All events',
    country: 'Country',
    allCountries: 'All countries',
    stateRegion: 'State / Region',
    allStates: 'All regions',
    eventType: 'Event type',
    ratingColumn: 'Rating',
    allTypes: 'All types',
    groupNonOfficial: 'Non-official events',
    groupOfficial: 'Official events',
    groupSocial: 'Social events',
    groupOther: 'Other',
    dateColumn: 'Date',
    championship: 'Championship',
    searchPlaceholder: 'Event name, code or city...',
    searchClear: 'Clear the search',
    chooseCountry: 'Pick a country',
    noneIn: 'Nothing here for {place} this season.',
    noneLiveIn: 'Nothing running in {place} today.',
    scopeLive: 'Events happening today',
    scopeUpcoming: 'Events in the next 30 days',
    scopeRecent: 'Events in the last 30 days',
    scopeChampionship: 'State, national and world championships',
    scopeCompleted: 'Completed',
    scopeFuture: 'Upcoming',
    scopeAll: 'All events in the season',
    noneUpcoming: 'Nothing scheduled in the next 30 days.',
    noneRecent: 'Nothing finished in the last 30 days.',
    noneChampionship: 'No championship, premier or World Championship events found.',
    streamWatch: 'Watch the stream',
    streamMissing: 'No stream',
    streamMissingBody: 'The organisers of this event have not published a broadcast, so there is nothing to open. Not every event is streamed.',
  },
  teams: {
    subtitle: 'Every FTC team in the world, ranked. Search any team from the bar above.',
    searchPlaceholder: 'Team number or name…',
    hint: 'Type at least two characters to search.',
    topTitle: 'World rankings',
    topNote: 'Every team’s best event of the season, ranked by the analytics provider. Positions move as more matches are played.',
    emptyTitle: 'World rankings aren’t out yet',
    emptyHint: 'The {season} season has only just begun — OPR rankings appear once enough matches are played. Open a past season, or search any team from the bar above.',
    downTitle: 'We couldn’t reach the rankings',
    downHint: 'The data is there; we just couldn’t read it this time. Reload in a moment, or search any team from the bar above.',
    emptyAction: 'View {season} rankings',
    colRank: 'Rank at event',
    colEvent: 'Event',
    colPlace: '#',
    colRegion: 'ST/RG',
    colCountry: 'CTRY',
    colWorldRank: 'World rank',
    region: 'Region',
    allRegions: 'All regions',
    page: 'Page',
    firstPage: 'First page',
    prev: 'Previous page',
    next: 'Next page',
    lastPage: 'Last page',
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
    streamHint: 'Shown on the event page and on the home board. Leave empty to use what the provider published. If match videos open at the wrong moment, add the correction in seconds to the end of a YouTube link: #shift=-515.',
    slotsLabel: 'Advancement slots',
    slotsHint: 'How many teams advance from this event. Leave empty for the usual four — the Advance tab and every later event use this number.',
    streamClear: 'Leave empty to remove the link.',
    save: 'Save',
    saving: 'Saving...',
    saved: 'Saved.',
    saveFailed: 'Could not save.',
    cardsTitle: 'Cards',
    cardsHint: 'Neither FTC Events nor FTC Scout publishes cards, so they are entered here and shown beside the team in the match list.',
    logosTitle: 'Logo submissions',
    logoReviewed: 'Reject',
    logoApprove: 'Approve',
    none: 'None',
    yellow: 'Yellow',
    red: 'Red',
    noMatches: 'This event has no qualification matches yet.',
    openEvent: 'Open the event',
    cardYellowTitle: 'Yellow card',
    cardRedTitle: 'Red card',
    todayTitle: 'Running and upcoming',
    todayHint: 'Events running now and starting within a week. Anything else: type its code above.',
    todayEmpty: 'No event is running, and none starts within a week.',
    streamOn: 'stream set',
    healthTitle: 'Data Health',
    healthHint:
      'Read from the same sync log and scan state the background job writes to. The cache figure is this one process only -- a serverless deployment runs several, each with its own copy, so two requests can briefly disagree after a sync.',
    healthDbDown: 'Database unreachable -- health data is not available.',
    healthLastSync: 'Last successful sync',
    healthLastAttempt: 'Last attempted sync',
    healthOk24h: 'Ok, last 24h',
    healthFailed24h: 'Failed, last 24h',
    healthSettled: 'Events settled',
    healthPending: 'Events pending',
    healthCache: 'Cache (this process)',
    healthRecent: 'Recent sync attempts',
    healthNever: 'Never',
    healthNoLogs: 'No sync attempts logged yet.',
  },
  event: {
    watchStream: 'Watch stream',
    eventWebsite: 'Event website',
    recapPng: 'Wrapped',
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
    leagueMeetNote:
      "Record and RP cover more than this event alone (the league's season-to-date standing for a League Meet, plus this event's own matches for a League Tournament). OPR and Earned are only this event's matches, so a team can show a record with no OPR yet if it hasn't played here.",
    findTeam: 'Team #',
    findTeamHighlight: 'Highlight',
    findTeamFilter: 'Filter',
    findTeamReset: 'Reset',
    qualMatches: 'Qualification matches',
    playoffMatches: 'Playoff matches',
    tabRecap: 'Team Wrapped',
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
    bestSetHere: 'set at this event',
    world: 'World',
    rpRank: 'RP rank',
    oprRank: 'OPR rank',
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
    home: 'Home',
    events: 'Events',
    teams: 'Teams',
    records: 'Season Records',
    countries: 'Countries',
    today: 'FTC Today',
    stories: 'Data Stories',
    predictions: 'Tools',
    hub: 'Favorites',
    mediaHub: 'Media Hub',
    rankFirst: 'World number one',
    rankTop5: 'Top 5 in the world',
    rankTop10: 'Top 10 in the world',
    rankTop20: 'Top 20 in the world',
    qualWorlds: 'Qualified to the FIRST World Championship',
    qualPremier: 'Competed at a FIRST Premier Event',
    eventWeight: 'Event weight',
    fieldStrength: 'Field strength',
    eliteTeams: 'Top 10 teams in the world',
    glowFirst: 'World #1',
    glowTop5: 'Top 5 world',
    glowTop10: 'Top 10 world',
    atWorld: 'Qualified to the World Championship',
    atWorldLast: 'At Worlds in {season}',
    qualWorldsLast: 'Qualified to the FIRST World Championship in {season}',
    qualNationals: 'Qualified to the National Championship',
    atNational: 'Qualified to the National Championship',
    atNationalLast: 'At Nationals in {season}',
    qualNationalsLast: 'Qualified to the National Championship in {season}',
    advancedTo: 'Advanced to {level}',
    teamTag: 'Team',
    eventTag: 'Event',
    guide: 'RoboGame Guide',
    teamRating: 'Team Rating',
    rating: 'World Rating',
    ratingTabTeam: 'Top Teams',
    ratingTabMatches: 'Top Matches',
    compare: 'Compare',
    rankedBy: 'Ranked by',
    order: 'Order',
    week: 'Season week',
    matchCalc: 'Match timer',
    reportProblem: 'Report a problem',
    reportTitle: 'Report a problem',
    reportBody:
      'Logos, social links and team names are taken from open sources and we do not make them up. To have yours corrected, write from the team’s own account and say which team you are.',
    addLogo: 'Add a logo',
    addLogoBody:
      'FIRST publishes no avatar for this team, so the tile shows the FIRST mark. Send a square PNG, JPG, WEBP or SVG, at least 200×200, as an attachment from the team’s own account — Instagram DM or e-mail below.',
    addLogoChoose: 'Choose a file',
    addLogoSend: 'Send',
    addLogoSending: 'Sending...',
    addLogoSent: 'Sent — thank you.',
    addLogoFailed: 'Could not send. Try again, or use Instagram or e-mail below.',
    scouting: 'Scouting',
    about: 'About',
    methodology: 'Methodology',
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
    worldRecords: 'Season records',
    topTeams: 'Top teams',
    seeAllShort: 'See all',
    recordsIntro:
      'FTC keeps records on the penalty-free score, so each one is shown twice: as the scoreboard read it, and as the alliance earned it.',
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
    oprPending:
      "This team has no counted match at this event: at a League Meet, the record shown is the whole league's season-to-date standing, not just this meet.",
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
    teamsUnit: 'teams',
    eventsUnit: 'events',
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
    addIg: {
      add: 'Add Instagram',
      title: 'Know this team’s Instagram?',
      note: 'Send us the handle and we will add it. Only the team’s own account — every one is checked before it goes on the page.',
      copy: 'Copy address',
      copied: 'Copied',
      mailApp: 'Mail app',
      gmail: 'Gmail',
    },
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
    simShare: 'Share',
    simShared: 'Link copied',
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
    recapOpen: 'Season Wrapped \u00bb',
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
    recapVersus: 'vs',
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
    sumActiveWorld: 'Teams in the season',
    sumWorldTeams: 'World Teams',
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
  countries: {
    title: 'Countries',
    subtitle: 'How deep each country’s field is, not only how good its best team is.',
    colCountry: 'Country',
    colRanked: 'Teams',
    colShare: 'Share',
    colElite: 'Top 1%',
    colEliteHint: 'Teams of this country inside the top one percent of the world by npOPR. The cut is taken across the whole world, so the column means the same thing in every row.',
    colWorlds: 'Worlds',
    colWorldsHint: 'Teams that played a World Championship division this season or last.',
    colNationals: 'Nationals',
    colNationalsHint: 'Teams that played this country’s own national championship this season or last.',
    colEvents: 'Events',
    colEventsHint: 'Events where at least one team of this country competed. Thirty teams across one event and thirty across nine are different countries.',
    colBest: 'Best team',
    colMedian: 'Median',
    colMedianHint: 'The middle team of this country, not its average: one strong team cannot lift it, so it says what an ordinary team here looks like.',
    colQuota: 'Houston',
    colQuotaHint: 'Slots this country’s national championship grants for next season’s FIRST Championship in Houston, straight from FIRST’s own advancement report. Blank where FIRST has not published a number for this country yet.',
    sumCountries: 'Countries with results',
    sumRanked: 'Teams with results',
    sumCutoff: 'Top 1% starts at',
  },
  tickets: {
    title: 'Tickets',
    subtitle: 'Who has already taken a seat at the next stage, slot by slot.',
    tabNationals: 'To Nationals',
    tabWorlds: 'To Worlds',
    scopeNationals:
      'Seats at this region’s own championship, earned at its qualifiers. A team keeps the first seat it earns, so a later event passes its slot down the order.',
    scopeWorlds:
      'Seats in Houston, from the quota FIRST publishes for each region. An empty slot is a seat that exists but has not been played for yet.',
    colDate: 'Date',
    colEvent: 'Event',
    colState: 'State / Region',
    colSlot: 'Slot',
    colTeam: 'Team',
    colPoints: 'Advance points',
    colPointsHint:
      'The same advancement points the event’s own Advance tab ranks by — section 4 of the manual, not a separate formula.',
    pointsShort: 'pts',
    oprShort: 'OPR',
    sumSlots: 'Slots',
    sumSecured: 'Secured',
    sumHouston: 'Houston quota',
    tbd: 'Not played yet',
    seat: 'seat',
    seats: 'seats',
    live: 'Playing now',
    pickRegion: 'Pick a country above to see its tickets.',
    empty: 'No advancing events in this region this season.',
    assumed: 'Where FIRST published no report, four slots were assumed.',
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
    regionalOnly:
      'Kazakhstan only. The season-wide scan has not finished, so this is the best result among Kazakhstan events — not a world record.',
    typeScope:
      'The record above is the whole season, every event type included. The event-type filter applies to the table below.',
    tabTopMatches: 'Top Matches',
    tabRegionTeams: 'Regional Rank by Team',
    tabRegionMatches: 'Regional Rank by Match',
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
      'Official results are never replaced by analytics: they live in separate fields and come from separate providers. A panel badged “computed” is an estimate, not a figure from the scoring system. The ranking itself only offers the OPR family (npOPR/auOPR/teOPR/npAVG) — EPA, CCWM and DPR are kept out of it on purpose, since that exact set is another FTC site’s own signature metric, not something FIRST defines.',
    terms: [
      { term: 'Rank', source: 'official', what: 'Position in qualification. The top 4 become alliance captains.' },
      { term: 'RP', source: 'official', what: 'Ranking Points per match. A win is 3, a tie 1, plus bonuses for game objectives.' },
      { term: 'W-L-T', source: 'official', what: 'Wins-losses-ties. Always qualification only — that is what the standings rank on.' },
      {
        term: 'OPR (npOPR / auOPR / teOPR)',
        source: 'scout',
        what: 'Points this team adds to its alliance on average, solved by least squares from every qualification match it played — split by total, autonomous and tele-op. npOPR excludes points the opponent gave away by committing fouls, which is why it is the figure used for ranking.',
      },
      {
        term: 'npAVG',
        source: 'scout',
        what: "The team's average penalty-free alliance score across its matches — simpler than OPR, and a useful check against it when OPR looks skewed by a small sample.",
      },
      {
        term: 'DPR / CCWM',
        source: 'scout',
        what: 'DPR is what opponents scored, on average, with this team on the field — lower is better defense, though FTC fields are divided so it reads more as "strength of schedule" than direct interference. CCWM is OPR minus DPR: contribution to the scoring margin rather than to the score itself. Both are computed but kept out of the public ranking (see note below).',
      },
      {
        term: 'Event / field strength',
        source: 'derived',
        what: 'A 1–5 star rating of how strong the field at an event was, from the average npOPR of teams that actually competed there — measured against every other event of the season, not an absolute score. Needs at least 10 events played and 4 teams at the event to rate at all; shown as provisional when most teams have no current-season OPR yet.',
      },
      {
        term: 'Advancement points',
        source: 'derived',
        what: 'Qualification + alliance-selection + playoff + award points, by FIRST’s own Table 4-1 formula for this season’s game manual — the same points that decide who actually advances to the next event. This is arithmetic on official results, not an opinion of ours.',
      },
      {
        term: 'Partner Finder compatibility',
        source: 'derived',
        what: 'Ranks an event’s unpicked teams for a given captain by how much each covers that team’s weakest scoring phase against the field average, plus a share of overall strength. The confidence label (low/medium/high) is just how many matches the candidate has played — few matches, don’t trust the number yet.',
      },
      {
        term: 'Alliance Simulator / prediction confidence',
        source: 'derived',
        what: 'A forecast alliance score is the sum of each side’s npOPR; the win margin is checked against how far real alliance scores at that event (or season-wide, for hand-picked pairings) actually spread. Confidence combines how far apart the two sides are relative to that spread, how many matches the model has to learn from, and how much the thinner side has played — never a bare coin-flip number.',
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
        title: 'Favourites',
        body: 'Follow the teams you care about and they come back everywhere — in the pickers, and together on one screen.',
      },
    ],
    marksTitle: 'What the marks mean',
    marksBody: 'A globe means the team reached the World Championship. A glowing number means the world top ten: gold is #1, blue the top five, white the top ten.',
    honest: 'Results come from FIRST. Anything computed here is labelled an estimate and never replaces an official figure.',
    close: 'Start',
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
    exportCsv: 'Export CSV',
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
    empty: 'No information for this tab yet.',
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
    note: 'Section 4 of the Competition Manual: teams are ranked by the advancement points they earned at this event, and the top ones take the slots the event was allocated. How many slots that is depends on the region; four is the usual number for a qualifier. Teams that already advanced from an earlier event in the same region are skipped: a slot goes to a team, not to an event.',
    empty: 'This event has no qualification results yet.',
    tab: 'Advance',
    unavailable: 'Temporarily unavailable. A championship’s real Houston quota is not something we can reliably compute yet — check back once FIRST publishes it.',
    scale: 'Table 4-1: qualification points follow the manual’s inverse-error-function curve, 16 down to 2 by rank; an alliance lead and the team it drafts both get 21 minus the pick order; 40 / 20 / 10 / 5 for the top four playoff finishes; 60 / 30 / 15 for Inspire and 12 / 6 / 3 for every other judged team award.',
    colQual: 'Qual',
    colAlliance: 'Alliance',
    colPlayoff: 'Playoff',
    colAward: 'Awards',
    colTotal: 'Total',
    advancing: 'advancing',
    teamsInQual: '{count} teams in qualification',
    highlighted: 'highlighted: {count} advance to a higher-level event',
    alreadyAdvanced: 'already advanced',
    advancesTo: 'Advances to {dest}',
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
    luck: 'Draw',
    luckHint: 'Schedule luck, not how well the team played: rank on strength alone minus the rank this schedule produces. Positive means an easier draw than the team’s own strength deserves -- weaker opponents, stronger partners; negative means the harder half of the field; zero is a fair schedule.',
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


const DICTS: Partial<Record<Lang, Dict>> = { en };

export function dict(lang: Lang): Dict {
  return DICTS[lang] ?? en;
}

/** Substitute `{name}` placeholders. */
/** "5th", "1st" -- порядковое место в строке. */
export function ordinalLabel(value: number | null | undefined, lang: Lang): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '--';
  const n = Math.round(value);
  const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

export function fill(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key) => String(values[key] ?? match));
}

export type { Dict };
