import type { FieldElement, ScoreRow } from './biobuzz';
import { FIELD_ELEMENTS, FIELD_IMAGE, GAME, MATCH_PHASES, PLAIN_GAME, RANKING_POINTS, SCORING } from './biobuzz';

/**
 * The guide in Russian.
 *
 * The defined terms stay in English on purpose -- POLLEN, NECTAR, HIVE, CELL,
 * TIP, FLOWER, GARDEN, PARK, LEAVE, ALLIANCE AREA, LOADING ZONE. They are the
 * manual's own vocabulary, every referee and every scoring screen at an event
 * uses them, and a guide that taught a Russian word for TIP would leave a team
 * unable to follow the match they are standing at. The sentences around them
 * are what is translated.
 *
 * The rule texts are not here at all. All 169 are quoted from the manual word
 * for word, which is the whole point of holding them: a translated rule is no
 * longer the rule you can show a referee.
 */

const PLAIN_GAME_RU: { q: string; a: string }[] = [
  {
    q: 'Что вообще надо делать?',
    a: 'Закидывать жёлтые шары (POLLEN) и шары своего цвета (NECTAR) туда, где за них дают очки: в два контейнера посередине, в четыре башни у стен или просто в свой угол пола.',
  },
  {
    q: 'Что такое HIVE?',
    a: 'Качели в центре. На них два контейнера, один смотрит вверх. Накидай в верхний достаточно шаров — и вся конструкция переворачивается. Этот переворот стоит 20 очков и это самое дорогое действие в игре.',
  },
  {
    q: 'Что такое FLOWER?',
    a: 'Башня у стены. Шары кидаешь сверху, POLLEN можно достать обратно снизу. Положишь туда свой NECTAR — башня считается твоей, и всё, что в ней лежит, стоит дороже.',
  },
  {
    q: 'Что такое GARDEN?',
    a: 'Твой участок пола. Каждый оставленный там шар — одно очко. Самый дешёвый способ, зато работает всегда.',
  },
  {
    q: 'Откуда берётся NECTAR?',
    a: 'Пять штук лежат в твоей ALLIANCE AREA с самого начала. За каждый переворот HIVE добавляется ещё один. За минуту до конца можно вводить все оставшиеся.',
  },
  {
    q: 'Чем кончается матч?',
    a: 'Застолбить башни своим NECTAR и уехать обратно в свою LOADING ZONE. Парковка там — 5 очков.',
  },
];

const PHASES_RU: Record<string, { label: string; note: string }> = {
  auto: {
    label: 'Автономка',
    note: 'Роботы едут по программе. LEAVE и AUTO PARK засчитываются в конце этого периода.',
  },
  transition: {
    label: 'Переход',
    note: 'Между AUTO и TELEOP. Трогать робота и его механизмы здесь нельзя.',
  },
  teleop: {
    label: 'Управление водителями',
    note: 'За руль садятся водители. За 60 секунд до конца можно ввести в игру весь оставшийся NECTAR.',
  },
};

const RANKING_RU: Record<string, string> = {
  WIN: 'Очков за матч больше, чем у соперника.',
  TIE: 'Очков за матч столько же, сколько у соперника.',
  'SWARM RP': 'Сумма LEAVE + PARK не ниже порога — на большинстве турниров это 16 очков.',
  'POLLINATOR 1 RP': 'Число TIP не ниже порога — на большинстве турниров это 4 TIP.',
  'POLLINATOR 2 RP': 'Число TIP не ниже порога — на большинстве турниров это 7 TIP.',
};

const SCORING_GROUP_RU: Record<string, string> = { Robot: 'Робот' };

const SCORING_RU: Record<string, string> = {
  'POLLEN and/or NECTAR remaining in CELL': 'POLLEN и/или NECTAR, оставшиеся в CELL',
  'Bottom NECTAR Bonus': 'Бонус за нижний NECTAR',
  'POLLEN and/or NECTAR in an owned FLOWER': 'POLLEN и/или NECTAR в своей FLOWER',
  'POLLEN and/or NECTAR in GARDEN': 'POLLEN и/или NECTAR в GARDEN',
};

const ELEMENTS_RU: Record<string, { what: string; how: string; scores: string[]; imageAlt?: string }> = {
  hive: {
    what: 'В центре поля. Одна рама держит красный и синий HIVE, каждый из двух CELL по краям. HIVE стоит на оси и устойчив в обоих положениях: держится, пока в верхнюю CELL не запустят достаточно POLLEN или NECTAR. Снизу каждой CELL — четыре разных AprilTag.',
    how: 'Запускать в ту CELL, что смотрит вверх. Это единственный способ засчитать TIP — переворачивать HIVE любым другим образом нельзя.',
    scores: [
      'HIVE TIP — 20 очков, и в AUTO, и в TELEOP',
      'POLLEN или NECTAR, оставшиеся в CELL к концу, — по 2 очка',
    ],
    imageAlt: 'Конструкция HIVE: рама с красным и синим HIVE, у каждого по две CELL.',
  },
  flower: {
    what: 'Четыре башни, закреплённые на стене поля. POLLEN и NECTAR кидают сверху, POLLEN можно достать снизу. Верхнее отверстие около 10,15 см и находится примерно в 54,6 см над плиткой, с бортиком 3,15 см, который направляет шар внутрь.',
    how: 'Забрасывать сверху, забирать через нижнее отверстие. Альянс делает FLOWER своей, положив туда NECTAR.',
    scores: ['Бонус за нижний NECTAR — 5 очков', 'POLLEN или NECTAR в своей FLOWER — по 2 очка'],
    imageAlt: 'Устройство FLOWER: верхнее отверстие и нижнее окно для забора.',
  },
  garden: {
    what: 'У каждого альянса своя: полоса пола шириной около 58,4 см, размеченная двумя лентами по 2,5 см. Считается после того, как к концу TELEOP всё остановилось. В мануале нарисована красная; синяя — её зеркальное отражение на другой стороне.',
    how: 'Загнать POLLEN и NECTAR в свою GARDEN и оставить их там.',
    scores: ['POLLEN или NECTAR в GARDEN — по 1 очку'],
  },
  pollen: {
    what: 'Жёлтые полиэтиленовые шары диаметром около 7,1 см, артикул am-5851_yellow. На полном поле их 40 (на сокращённом — 20). Они не идеально круглые и немного различаются по размеру.',
    how: 'Собирать, запускать в CELL, класть в FLOWER или оставлять в своей GARDEN.',
    scores: ['2 очка в CELL или в своей FLOWER', '1 очко в GARDEN'],
  },
  nectar: {
    what: 'Шары покрупнее, около 9,1 см, красные (am-5852_red) и синие (am-5852_blue). На полном поле по восемь каждого цвета.',
    how: 'NECTAR входит в игру по ходу матча — по одному за каждый HIVE TIP из пяти, лежащих в ALLIANCE AREA, и все оставшиеся, когда до конца остаётся 60 секунд. Именно NECTAR закрепляет FLOWER за альянсом.',
    scores: [
      'Бонус за нижний NECTAR — 5 очков',
      '2 очка в CELL или в своей FLOWER',
      '1 очко в GARDEN',
    ],
  },
  'alliance-area': {
    what: 'Место, где каждый альянс держит пять NECTAR в начале матча. По одной области с каждой стороны, красная и синяя.',
    how: 'За каждый HIVE TIP можно ввести один NECTAR. За 60 секунд до конца — все оставшиеся.',
    scores: [],
  },
  'loading-zone': {
    what: 'У каждого альянса своя: около 58,4 см в глубину и 27,95 см в ширину, границы заданы швами плитки. В мануале нарисована красная; синяя зеркальна ей на другой стороне.',
    how: 'Вернуться сюда к концу — PARK засчитывается и в AUTO, и в TELEOP.',
    scores: ['PARK — 5 очков в AUTO и 5 в TELEOP'],
  },
  start: {
    what: 'Где твой робот стоит до начала автономки. Только своя половина — колонки A, B и C у красных, D, E и F у синих — и он должен касаться стены вокруг поля. Где угодно вдоль этой стены, в любую сторону: на картинке с десяток законных мест, и ни одно не правильнее другого.',
    how: 'Поставь робота к своей стене ровно с 4 POLLEN, сложенного в стартовый габарит. Не в LOADING ZONE, не касаясь FLOWER, ни за что не зацепившись. Дальше не трогай — после init он должен стоять совершенно неподвижно, и больше ничего твоего на поле быть не должно. Ошибёшься — матч просто не начнётся, пока не исправишь; если быстро исправить нельзя, робота отключат на этот матч.',
    scores: [],
    imageAlt: 'Рисунок 11-1: примеры разрешённых стартовых позиций робота, красные с одной стороны и синие с другой.',
  },
};

const OBJECTIVE_RU =
  'Роботы собирают POLLEN и NECTAR и перевозят их в свой GARDEN, кладут в FLOWER и запускают в CELL, чтобы перевернуть HIVE. За каждый HIVE TIP в игру входит один из пяти NECTAR, лежащих в ALLIANCE AREA; за 60 секунд до конца — все оставшиеся. Заканчивают тем, что закрепляют FLOWER своим NECTAR и возвращаются в LOADING ZONE.';

/** Everything the guide renders, in one language. */
export interface GameText {
  objective: string;
  plainGame: { q: string; a: string }[];
  phases: { id: string; label: string; seconds: number; note: string }[];
  scoring: ScoreRow[];
  rankingPoints: { label: string; rp: number; earned: string }[];
  elements: FieldElement[];
  fieldImage: { src: string; alt: string; caption: string };
}

export function gameText(lang: string): GameText {
  if (lang !== 'ru') {
    return {
      objective: GAME.objective,
      plainGame: PLAIN_GAME,
      phases: MATCH_PHASES,
      scoring: SCORING,
      rankingPoints: RANKING_POINTS,
      elements: FIELD_ELEMENTS,
      fieldImage: FIELD_IMAGE,
    };
  }

  return {
    objective: OBJECTIVE_RU,
    plainGame: PLAIN_GAME_RU,
    phases: MATCH_PHASES.map((phase) => ({ ...phase, ...(PHASES_RU[phase.id] ?? {}) })),
    scoring: SCORING.map((row) => ({
      ...row,
      group: SCORING_GROUP_RU[row.group] ?? row.group,
      achievement: SCORING_RU[row.achievement] ?? row.achievement,
    })),
    rankingPoints: RANKING_POINTS.map((row) => ({ ...row, earned: RANKING_RU[row.label] ?? row.earned })),
    elements: FIELD_ELEMENTS.map((element) => {
      const ru = ELEMENTS_RU[element.id];
      return ru ? { ...element, ...ru, imageAlt: ru.imageAlt ?? element.imageAlt } : element;
    }),
    fieldImage: {
      ...FIELD_IMAGE,
      alt: 'Поле BIOBUZZ со всеми подписанными элементами: конструкция HIVE, четыре FLOWER, обе GARDEN, LOADING ZONE и ALLIANCE AREA.',
      caption: 'Рисунок 9-1 — BIOBUZZ',
    },
  };
}
