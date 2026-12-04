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
 * числа. Место результата среди всех турниров сезона и даёт звёзды: доли
 * пятая десятая часть турниров, четвёртая -- четверть, и так далее, поэтому
 * шкала сама себя объясняет и не зависит от того, сколько очков даёт игра
 * этого сезона.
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
  /** 1-5, по доле среди турниров сезона. */
  stars: number;
  /**
   * У большинства заявленных команд турнира своего npOPR в базе ещё нет --
   * рано в сезоне или сам турнир только начался. Цифра посчитана честно по
   * тем, у кого результат есть, но устареет быстрее, чем у турнира, где
   * известны все.
   */
  provisional: boolean;
}

/** Границы долей: пятая звезда -- верхняя десятая часть, и так вниз. */
const BANDS: { share: number; stars: number }[] = [
  { share: 0.1, stars: 5 },
  { share: 0.25, stars: 4 },
  { share: 0.5, stars: 3 },
  { share: 0.75, stars: 2 },
];

export function starsFor(position: number, total: number): number {
  if (total <= 0) return 1;
  const share = position / total;
  for (const band of BANDS) if (share <= band.share) return band.stars;
  return 1;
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
     * сильная команда вывела бы такой турнир в пять звёзд поверх настоящих
     * чемпионатов.
     */
    /**
     * Шкала долей требует выборки.
     *
     * Пока сыграно несколько турниров, делить их на пятые и четвёртые части
     * нечего: первый же окажется «лучшим в сезоне» и получит пять звёзд, ни с
     * чем по сути не сравнившись. До десяти турниров звёзд нет вовсе.
     */
    const ranked = [...byEvent.entries()]
      .filter(([, value]) => value.oprs.length >= 4)
      .map(([code, value]) => ({
        code,
        average: fieldScore(value.oprs),
        teams: value.oprs.length,
        provisional: value.oprs.length / value.total < PROVISIONAL_SHARE,
      }))
      .sort((a, b) => b.average - a.average);

    if (ranked.length < 10) return new Map<string, EventStrength>();

    return new Map(
      ranked.map((entry, index) => [
        entry.code,
        {
          average: entry.average,
          teams: entry.teams,
          stars: starsFor(index + 1, ranked.length),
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
