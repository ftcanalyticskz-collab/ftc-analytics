import { cached } from './cache';
import { config } from './config';

/**
 * Насколько сильный состав приехал на турнир.
 *
 * Вес турнира (`eventDifficulty`) говорит о его ставке: квалификация выше
 * лигового мита, чемпионат выше квалификации. Это свойство самого турнира и
 * не меняется от того, кто на него заявился. А вопрос «куда смотреть в эти
 * выходные» -- про другое: на лиговом мите может собраться половина сильнейших
 * команд штата, а на чемпионате маленькой страны -- десяток новичков.
 *
 * Здесь считается именно состав, и не одним средним по полю: турнир с одной
 * командой-звездой и дюжиной новичков -- не то же самое, что турнир из дюжины
 * ровно сильных команд, а простое среднее их не различает. `fieldScore`
 * смотрит и на вершину поля, и на его типичного участника отдельно -- см.
 * ниже, почему пополам и почему именно тройка и медиана, а не какие-то другие
 * числа.
 *
 * Уровень 1-10 -- не доля среди турниров текущего сезона, а фиксированные
 * пороги `fieldScore`, посчитанные один раз по всей истории (см.
 * `scripts/fieldScoreDeciles.cjs`). Доле пришлось бы ждать выборку -- в
 * начале сезона первый же турнир стал бы «лучшим», ни с чем не сравнившись --
 * и значение турнира плавало бы по ходу сезона, когда в сравнение добавляются
 * более сильные поля. Фиксированная шкала даёт уровень с первого турнира
 * сезона и не меняет его потом.
 *
 * Считается по уже сыгранному, и только по тому, что уже лежит в базе: живых
 * запросов к FIRST отсюда нет сознательно. Подменить недостающий npOPR
 * прошлосезонным значением команды можно было бы через `getEventPriorOpr`
 * (как это уже делает прогноз на ещё не начавшийся турнир), но этот модуль
 * считает все турниры сезона разом, и под каждый турнир с пробелами пришлось
 * бы тянуть историю отсутствующих команд живьём -- на холодной базе это
 * десятки сетевых запросов на одну загрузку страницы Events и реальный повтор
 * истории с таймаутами FIRST (см. `COMPETITIVE_INTELLIGENCE_AUDIT.md`),
 * проверено: страница уходила за 40 секунд. Команда без npOPR здесь просто
 * не попадает в расчёт -- выдумывать её силу нельзя, а подтягивать чужим
 * сетевым запросом ценой скорости страницы для всех -- тоже.
 */

export interface EventStrength {
  /** Composite-очки состава -- см. `fieldScore`. Не npOPR напрямую. */
  average: number;
  /** Сколько команд попало в расчёт. */
  teams: number;
  /** 1-10, по фиксированным порогам `fieldScore` -- см. `levelFor`. */
  level: number;
  /**
   * У большинства заявленных команд турнира своего npOPR в базе ещё нет --
   * рано в сезоне или сам турнир только начался. Цифра посчитана честно по
   * тем, у кого результат есть, но устареет быстрее, чем у турнира, где
   * известны все.
   */
  provisional: boolean;
}

/**
 * Пороги `fieldScore` по децилям всей истории (2022-2026, ~5500 турниров с
 * составом не меньше четырёх команд) -- `scripts/fieldScoreDeciles.cjs`.
 * Турнир с очками не выше `LEVEL_CUTOFFS[i]` получает уровень `i + 1`; выше
 * последнего порога -- уровень 10.
 */
const LEVEL_CUTOFFS = [23.2, 29.8, 35.7, 41.3, 46.7, 52.3, 58.8, 68.1, 83.5];

export function levelFor(score: number): number {
  for (let index = 0; index < LEVEL_CUTOFFS.length; index++) {
    if (score <= LEVEL_CUTOFFS[index]) return index + 1;
  }
  return 10;
}

function median(sortedAsc: number[]): number {
  const mid = Math.floor(sortedAsc.length / 2);
  return sortedAsc.length % 2 === 0 ? (sortedAsc[mid - 1] + sortedAsc[mid]) / 2 : sortedAsc[mid];
}

/** Сколько команд с вершины поля считаются «верхом» для первой половины очков. */
const TOP_N = 3;
/** Поровну между вершиной и типичной командой -- ни одна половина не главнее. */
const TOP_WEIGHT = 0.5;

/**
 * Очки состава: половина -- средняя сила первой тройки, половина -- медиана
 * всего поля.
 *
 * Тройка, а не вся верхушка: на турнире в четыре команды (минимум, с которого
 * турнир вообще попадает в шкалу) «топ-N» не может быть больше поля, а тройка
 * -- это ещё не всё поле, и ранние выбывания одной команды не решают исход.
 * Медиана, а не среднее по всем: одна команда-ракета или один новичок с
 * нулём очков сдвигают среднее по полю сильнее, чем медиану, а вопрос именно
 * в том, с кем встретится типичный участник, а не в сумме всех баллов.
 */
export function fieldScore(oprs: number[]): number {
  if (oprs.length === 0) return 0;
  const sorted = [...oprs].sort((a, b) => a - b);
  const top = sorted.slice(-Math.min(TOP_N, sorted.length));
  const topAverage = top.reduce((sum, value) => sum + value, 0) / top.length;
  return TOP_WEIGHT * topAverage + (1 - TOP_WEIGHT) * median(sorted);
}

/** Выше этой доли команд без npOPR турнир подписывается как provisional. */
const PROVISIONAL_SHARE = 0.5;

export async function getEventStrength(season: number): Promise<Map<string, EventStrength>> {
  return cached(
    `eventStrength:${season}`,
    config.ttl.static,
    async () => {
    // Слой базы подтягивается при вызове: без него модуль остаётся
    // арифметикой, и шкалу звёзд можно проверить отдельным запуском.
    const { storedTeamRows } = await import('./seasonStore');
    const rows = (await storedTeamRows(season, 'All')) ?? [];

    // Одна команда -- одна строка её результата на этом турнире.
    const byEvent = new Map<string, { oprs: number[]; total: number }>();
    for (const row of rows) {
      const found = byEvent.get(row.eventCode) ?? { oprs: [], total: 0 };
      found.total += 1;
      if (row.npOpr != null) found.oprs.push(row.npOpr);
      byEvent.set(row.eventCode, found);
    }

    /**
     * Турниры на три команды и меньше в шкалу не идут.
     *
     * Composite-очки по двум строкам -- это не состав, а случайность, и одна
     * сильная команда вывела бы такой турнир в десятый уровень поверх
     * настоящих чемпионатов.
     */
    const ranked = [...byEvent.entries()]
      .filter(([, value]) => value.oprs.length >= 4)
      .map(([code, value]) => ({
        code,
        average: fieldScore(value.oprs),
        teams: value.oprs.length,
        provisional: value.oprs.length / value.total < PROVISIONAL_SHARE,
      }));

    return new Map(
      ranked.map((entry) => [
        entry.code,
        {
          average: entry.average,
          teams: entry.teams,
          level: levelFor(entry.average),
          provisional: entry.provisional,
        },
      ]),
    );
    },
    // Пустая карта означает либо реальное затишье, либо что база была
    // недоступна в момент запроса (см. `cache.ts`): держать её наравне с
    // настоящим ответом значило бы запереть пустые звёзды на все 15 минут,
    // даже если база поднялась секундой позже.
    (value) => (value.size === 0 ? config.ttl.live : config.ttl.static),
  );
}
