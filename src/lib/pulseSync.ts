import 'server-only';
import { getLandingOverview } from './landing';
import { getTeamRecords } from './leaderboard';
import { getRegionCounts } from './regionCounts';
import {
  diffSnapshots,
  readSnapshot,
  writeSnapshot,
  type ObservedChanges,
  type PulseDelta,
  type PulseSnapshot,
} from './pulse';

/**
 * Фоновое обновление: снять слепок сезона, сравнить с прошлым, записать.
 *
 * Это и есть «автоматический сбор данных» из задания, и устроен он намеренно
 * скромно. Сайт не держит собственную копию результатов -- он читает их у
 * провайдера на каждый запрос и кэширует на живое окно. Копия понадобилась бы
 * ради скорости, а скорость здесь и так есть; зато копия немедленно принесла
 * бы вопрос «что показывать, когда наша копия и официальные данные
 * расходятся», на который нет хорошего ответа.
 *
 * Поэтому фоновая задача не копирует данные, а запоминает ровно то, чего в
 * текущем состоянии не видно: каким был рекорд, кто был первым, сколько было
 * команд. Без этого нельзя сказать «рекорд побит» -- а это и есть новость.
 *
 * Побочная польза: задача прогревает кэш провайдерских ответов, так что
 * первый посетитель после паузы попадает на тёплый, а не ждёт сборку сам.
 */

export interface PulseResult {
  season: number;
  /** Записался ли слепок. False -- хранилище недоступно. */
  stored: boolean;
  snapshot: PulseSnapshot;
  delta: PulseDelta;
  /** Сколько ушло на сборку. */
  durationMs: number;
}

/** Сколько верхних строк рейтинга помнить. */
const LEADERS = 10;

/**
 * Снять слепок текущего состояния сезона.
 *
 * Регионы -- отдельный запрос, и он самый дорогой из трёх: сто двадцать восемь
 * счётчиков одним пакетом. Его отказ не должен стоить слепка целиком, поэтому
 * при неудаче берётся прошлое значение, а не ноль: ноль прочитался бы как
 * «все команды региона исчезли» и дал бы ложный прирост на следующем шаге.
 */
export async function buildSnapshot(season: number, previous: PulseSnapshot | null): Promise<PulseSnapshot> {
  const [overview, ranking, regions] = await Promise.all([
    getLandingOverview(season),
    getTeamRecords({ season, page: 1 }).catch(() => null),
    getRegionCounts(season).catch(() => ({})),
  ]);

  const leaders = (ranking?.rows ?? [])
    .filter((row) => row.place !== null)
    .slice(0, LEADERS)
    .map((row) => ({
      teamNumber: row.teamNumber,
      name: row.name || null,
      country: row.country,
      place: row.place as number,
      npOpr: row.npOpr,
    }));

  return {
    season,
    takenAt: new Date().toISOString(),
    activeTeams: overview.activeTeams,
    matchesPlayed: overview.matchesPlayed,
    eventsCompleted: overview.eventsCompleted,
    eventsTotal: overview.eventsTotal,
    records: overview.records.map((record) => ({
      key: record.key,
      value: record.value,
      teams: record.teams.map((team) => team.number),
      eventCode: record.eventCode,
      eventName: record.eventName,
      country: record.teams[0]?.country ?? null,
      date: record.date,
    })),
    // Рейтинг не ответил -- помним прежних лидеров. Пустой список означал бы
    // «лидера нет», и на следующем шаге любая команда стала бы «новым первым».
    leaders: leaders.length > 0 ? leaders : previous?.leaders ?? [],
    regionTeams: Object.keys(regions).length > 0 ? regions : previous?.regionTeams ?? {},
    completedEvents: overview.recentEvents.map((event) => event.code),
    observed: null,
  };
}

/**
 * Полный проход: прочитать прошлый слепок, снять новый, записать его вместе с
 * тем, что изменилось.
 */
export async function refreshPulse(season: number): Promise<PulseResult> {
  const started = Date.now();

  const previous = await readSnapshot(season).catch(() => null);
  const fresh = await buildSnapshot(season, previous);
  const delta = diffSnapshots(previous, fresh);

  /**
   * Замеченное кладётся в слепок только когда оно есть.
   *
   * Пустой `observed` затёр бы предыдущий -- и смена лидера, замеченная
   * пятнадцать минут назад, исчезла бы из ленты раньше, чем её успели
   * прочитать. Поэтому при отсутствии изменений прошлая запись сохраняется,
   * пока её не вытеснит следующая.
   */
  const observed: ObservedChanges | null =
    delta.leaders.length > 0 || delta.regionGrowth.length > 0 || delta.teamGrowth !== null
      ? {
          since: delta.since,
          leaders: delta.leaders,
          regionGrowth: delta.regionGrowth,
          teamGrowth: delta.teamGrowth,
        }
      : previous?.observed ?? null;

  const snapshot: PulseSnapshot = { ...fresh, observed };
  const stored = await writeSnapshot(snapshot);

  return { season, stored, snapshot, delta, durationMs: Date.now() - started };
}
