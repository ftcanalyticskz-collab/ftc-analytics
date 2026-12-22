import { liveDb, persist } from './db';

/**
 * Законченные сезоны команды, посчитанные один раз.
 *
 * Профиль команды собирался на каждый запрос: обход всей карьеры от года
 * дебюта, сезон за сезоном, турнир за турниром. Параллелится это по сезонам,
 * но упирается в ограничитель одновременных запросов, и в сумме выходит
 * ~150 обращений к FIRST и 15-23 секунды на одно открытие страницы.
 *
 * Сезон, который отсудили, больше не меняется. Значит его достаточно
 * посчитать один раз и положить сюда; потом обход нужен только для текущего
 * сезона, который ещё идёт.
 *
 * Строка пишется и для сезона, в котором команда не выступала (`events: 0`):
 * иначе «ничего не нашлось» было бы неотличимо от «ещё не считали», и такой
 * сезон обходился бы заново каждый раз. Здесь хранится «мы это знаем», а не
 * «тут что-то было».
 */

export interface StoredCareerSeason {
  season: number;
  events: number;
  wins: number;
  losses: number;
  ties: number;
  peakPlacement: number | null;
  opr: number | null;
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
  awards: { type: string; placement: number }[];
}

/** Награды лежат в JSON-поле, и прочитать их обратно нужно с проверкой. */
function toAwards(value: unknown): { type: string; placement: number }[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    if (typeof item !== 'object' || item === null) return [];
    const { type, placement } = item as Record<string, unknown>;
    if (typeof type !== 'string' || typeof placement !== 'number') return [];
    return [{ type, placement }];
  });
}

/** Что уже посчитано по этой команде; пустая карта, если база недоступна. */
export async function readCareerSeasons(
  teamNumber: number,
): Promise<Map<number, StoredCareerSeason>> {
  const known = new Map<number, StoredCareerSeason>();
  const db = await liveDb();
  if (!db) return known;

  try {
    const rows = await db.teamCareerSeason.findMany({
      where: { teamNumber },
      orderBy: { season: 'asc' },
    });
    for (const row of rows) {
      known.set(row.season, {
        season: row.season,
        events: row.events,
        wins: row.wins,
        losses: row.losses,
        ties: row.ties,
        peakPlacement: row.peakPlacement,
        opr: row.opr,
        autoOpr: row.autoOpr,
        teleOpr: row.teleOpr,
        endgameOpr: row.endgameOpr,
        awards: toAwards(row.awards),
      });
    }
  } catch (error) {
    // Таблицы может не быть -- например, схему ещё не накатили. Тогда профиль
    // просто считается как раньше, медленно, но верно.
    console.warn(
      '[career] read failed:',
      error instanceof Error ? error.message : error,
    );
  }

  return known;
}

/**
 * Сохранить законченные сезоны. Текущий сюда не попадает: он ещё идёт.
 *
 * Пишется в стороне от ответа -- если база молчит, страница всё равно
 * отдаётся, просто следующий заход снова заплатит за обход.
 */
export async function writeCareerSeasons(
  teamNumber: number,
  rows: StoredCareerSeason[],
): Promise<void> {
  if (rows.length === 0) return;

  await persist('career.write', async (db) => {
    for (const row of rows) {
      await db.teamCareerSeason.upsert({
        where: { teamNumber_season: { teamNumber, season: row.season } },
        create: { teamNumber, ...row, awards: row.awards },
        update: { ...row, awards: row.awards, syncedAt: new Date() },
      });
    }
  });
}
