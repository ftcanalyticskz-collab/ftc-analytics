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
 * Здесь считается именно состав: средний npOPR команд, игравших на турнире, и
 * место этого среднего среди всех турниров сезона. Звёзды -- доли: пятая
 * десятая часть турниров, четвёртая -- четверть, и так далее, поэтому шкала
 * сама себя объясняет и не зависит от того, сколько очков даёт игра этого
 * сезона.
 *
 * Считается по уже сыгранному. У турнира, который ещё впереди, состава в наших
 * данных нет, и звёзд у него не будет: выдумывать силу по списку заявок,
 * которого мы не видим, нельзя.
 */

export interface EventStrength {
  /** Средний npOPR команд турнира. */
  average: number;
  /** Сколько команд попало в расчёт. */
  teams: number;
  /** 1-5, по доле среди турниров сезона. */
  stars: number;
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

export async function getEventStrength(season: number): Promise<Map<string, EventStrength>> {
  return cached(`eventStrength:${season}`, config.ttl.static, async () => {
    // Слой базы подтягивается при вызове: без него модуль остаётся
    // арифметикой, и шкалу звёзд можно проверить отдельным запуском.
    const { storedTeamRows } = await import('./seasonStore');
    const rows = (await storedTeamRows(season, 'All')) ?? [];

    // Одна команда -- один её результат на этом турнире; npOPR без него пуст.
    const sums = new Map<string, { total: number; teams: number }>();
    for (const row of rows) {
      if (row.npOpr == null) continue;
      const found = sums.get(row.eventCode) ?? { total: 0, teams: 0 };
      found.total += row.npOpr;
      found.teams += 1;
      sums.set(row.eventCode, found);
    }

    /**
     * Турниры на три команды и меньше в шкалу не идут.
     *
     * Среднее по двум строкам -- это не состав, а случайность, и одна сильная
     * команда вывела бы такой турнир в пять звёзд поверх настоящих чемпионатов.
     */
    /**
     * Шкала долей требует выборки.
     *
     * Пока сыграно несколько турниров, делить их на пятые и четвёртые части
     * нечего: первый же окажется «лучшим в сезоне» и получит пять звёзд, ни с
     * чем по сути не сравнившись. До десяти турниров звёзд нет вовсе.
     */
    const ranked = [...sums.entries()]
      .filter(([, value]) => value.teams >= 4)
      .map(([code, value]) => ({ code, average: value.total / value.teams, teams: value.teams }))
      .sort((a, b) => b.average - a.average);

    if (ranked.length < 10) return new Map<string, EventStrength>();

    return new Map(
      ranked.map((entry, index) => [
        entry.code,
        { average: entry.average, teams: entry.teams, stars: starsFor(index + 1, ranked.length) },
      ]),
    );
  });
}
