import type { Lang } from './i18n';

/**
 * Сценарий вступительного ролика.
 *
 * Лежит отдельно от общего словаря намеренно: это не подписи интерфейса, а
 * текст одной страницы, который переписывают целиком, когда меняется то, что
 * мы хотим рассказать. В `i18n.ts` он добавил бы три десятка строк, которые
 * никто, кроме этой страницы, не читает.
 *
 * Каждая сцена -- одна мысль: короткая фраза, в ней одно слово акцентом, и
 * экран сайта, который эту мысль показывает. Пустой `path` означает кадр без
 * экрана: там остаётся только знак, и такие кадры разбивают ролик на части.
 *
 * Ролик рассказывает, как сайтом пользуются, а не чем он хорош: сначала
 * команда, потом турнир, потом то, что считается поверх турнира. Так же
 * устроены ролики, которые для этого снимают: экран, одна подпись, дальше.
 */
export interface IntroScene {
  /** Фраза целиком; `accent` -- кусок, который горит красным. */
  text: string;
  accent: string;
  /** Что показать в рамке телефона. Пусто -- кадр только со знаком. */
  path: string;
  /**
   * Особый кадр вместо экрана сайта.
   *
   * `compare` -- три сайта рядом: два чужих и наш.
   */
  kind?: 'compare';
  /** Строка мелким шрифтом под особым кадром. */
  note?: string;
  /**
   * На сколько точек прокрутить страницу внутри рамки за время сцены.
   *
   * Неподвижный экран читается как картинка, а не как сайт: в роликах, по
   * которым это сделано, кадр всегда едет. Прокрутка идёт по самой странице,
   * медленно и до конца сцены, так что видно и шапку, и то, что ниже.
   */
  scroll?: number;
}

/**
 * Сколько длится одна сцена.
 *
 * Четыре секунды -- время, за которое успеваешь прочитать фразу и посмотреть
 * на экран. Двенадцать сцен плюс концовка дают около минуты: столько же идут
 * ролики, по которым это сделано.
 */
export const SCENE_MS = 4000;

/** Концовка держится дольше: её читают и по ней запоминают адрес. */
export const ENDING_MS = 6000;

export function introScenes(lang: Lang, season: number, event: string): IntroScene[] {
  const prefix = `/${lang}/${season}`;
  // Приветственный тур перекрыл бы собой первый же кадр.
  const tour = 'tour=off';

  if (lang === 'ru') {
    return [
      { text: 'Каждая команда FTC. Каждый матч.', accent: 'Каждый матч.', path: `${prefix}?${tour}`, scroll: 900 },
      { text: 'Это FTC Analytics.', accent: 'FTC Analytics.', path: '' },
      {
        text: 'Рейтинг команд — мира, страны, региона.',
        accent: 'мира, страны, региона',
        path: `${prefix}/teams?${tour}`,
        scroll: 700,
      },
      {
        text: 'Команда целиком: сезон, рекорды, матчи.',
        accent: 'сезон, рекорды, матчи',
        path: `${prefix}/teams/32728?${tour}`,
        scroll: 1400,
      },
      {
        text: 'Любой турнир: расписание, таблица, награды.',
        accent: 'награды',
        path: `${prefix}/events?${tour}`,
        scroll: 800,
      },
      {
        text: 'Таблица рангов обновляется по ходу матчей.',
        accent: 'по ходу матчей',
        path: `${prefix}/events/${event}?tab=rankings&${tour}`,
        scroll: 900,
      },
      {
        text: 'Разведка: с чем приехали и что показали.',
        accent: 'что показали',
        path: `${prefix}/events/${event}?tab=teams&${tour}`,
        scroll: 900,
      },
      {
        text: 'Кто выходит дальше — по очкам из мануала.',
        accent: 'по очкам из мануала',
        path: `${prefix}/events/${event}?tab=advance&${tour}`,
        scroll: 900,
      },
      {
        text: 'Альянс собирается до выбора, в симуляторе.',
        accent: 'до выбора',
        path: `${prefix}/events/${event}?tab=tools&${tour}`,
        scroll: 700,
      },
      {
        text: 'Прогноз на матч с измеренной погрешностью.',
        accent: 'с измеренной погрешностью',
        // Общая страница прогнозов, а не вкладка турнира: у сыгранного
        // турнира прогнозировать нечего, и в кадре была пустая страница.
        path: `${prefix}/predictions?${tour}`,
        scroll: 700,
      },
      {
        text: 'Рекорды сезона — по всему миру.',
        accent: 'по всему миру',
        path: `${prefix}/records?${tour}`,
        scroll: 1000,
      },
      {
        text: 'Таймер матча — со звуком с поля.',
        accent: 'со звуком с поля',
        path: `${prefix}/match-calc?${tour}`,
        scroll: 500,
      },
      {
        text: 'Гид по игре: правила и очки, разобранные по полкам.',
        accent: 'правила и очки',
        path: `${prefix}/robogame-guide?${tour}`,
        scroll: 1200,
      },
      {
        text: 'Про FTC считают втроём.',
        accent: 'втроём',
        path: '',
        kind: 'compare',
        note: 'Разведка, очки за выход дальше, прогнозы, рекорды и таймер матча — в одном месте, по-русски и по-английски.',
      },
      { text: 'Всё из официальных источников.', accent: 'официальных источников', path: '' },
    ];
  }

  return [
    { text: 'Every FTC team. Every match.', accent: 'Every match.', path: `${prefix}?${tour}`, scroll: 900 },
    { text: 'This is FTC Analytics.', accent: 'FTC Analytics.', path: '' },
    {
      text: 'Team rating — world, country, region.',
      accent: 'world, country, region',
      path: `${prefix}/teams?${tour}`,
      scroll: 700,
    },
    {
      text: 'A team in full: season, records, matches.',
      accent: 'season, records, matches',
      path: `${prefix}/teams/32728?${tour}`,
      scroll: 1400,
    },
    {
      text: 'Any event: schedule, standings, awards.',
      accent: 'awards',
      path: `${prefix}/events?${tour}`,
      scroll: 800,
    },
    {
      text: 'Rankings keep up with the matches.',
      accent: 'keep up',
      path: `${prefix}/events/${event}?tab=rankings&${tour}`,
      scroll: 900,
    },
    {
      text: 'Scouting: what they arrived with, what they did.',
      accent: 'what they did',
      path: `${prefix}/events/${event}?tab=teams&${tour}`,
      scroll: 900,
    },
    {
      text: 'Who advances — by the manual’s points.',
      accent: 'the manual’s points',
      path: `${prefix}/events/${event}?tab=advance&${tour}`,
      scroll: 900,
    },
    {
      text: 'Build the alliance before the pick.',
      accent: 'before the pick',
      path: `${prefix}/events/${event}?tab=tools&${tour}`,
      scroll: 700,
    },
    {
      text: 'A match forecast with a measured error.',
      accent: 'a measured error',
      // Общая страница прогнозов, а не вкладка турнира: у сыгранного
      // турнира прогнозировать нечего, и в кадре была пустая страница.
      path: `${prefix}/predictions?${tour}`,
      scroll: 700,
    },
    {
      text: 'Season records, from the whole world.',
      accent: 'the whole world',
      path: `${prefix}/records?${tour}`,
      scroll: 1000,
    },
    {
      text: 'The match timer — with the sound from the field.',
      accent: 'the sound from the field',
      path: `${prefix}/match-calc?${tour}`,
      scroll: 500,
    },
    {
      text: 'The game guide: rules and points, taken apart.',
      accent: 'rules and points',
      path: `${prefix}/robogame-guide?${tour}`,
      scroll: 1200,
    },
    {
      text: 'Three sites now count FTC.',
      accent: 'Three sites',
      path: '',
      kind: 'compare',
      note: 'Scouting, advancement points, forecasts, records and the match timer — in one place, in English and Russian.',
    },
    { text: 'All from the official sources.', accent: 'the official sources', path: '' },
  ];
}
