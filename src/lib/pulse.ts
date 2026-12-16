import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { Prisma } from '@prisma/client';
import { liveDb } from './db';

/**
 * Что сайт знал о сезоне в прошлый раз.
 *
 * Лента новостей держится на двух разных вещах, и смешивать их нельзя.
 *
 * Большую часть можно вывести прямо из данных провайдера на каждый запрос:
 * турнир кончился -- у него есть победитель и награды; турнир на этой неделе --
 * он ближайший. Такая новость не требует памяти, и именно поэтому она всегда
 * правдива: она не утверждение о прошлом, а пересказ текущего состояния.
 *
 * Но есть и события, которых в текущем состоянии не видно вовсе. «Рекорд мира
 * побит» -- это не факт о сегодняшнем рекорде, а разница между сегодняшним и
 * вчерашним. «Команда поднялась на первое место» -- то же самое. Чтобы
 * сказать такое, нужно помнить, как было.
 *
 * Здесь и лежит эта память: короткий слепок сезона, снимаемый фоновой задачей.
 * Хранилище -- та же база Postgres, что и у всего остального: слепок обязан
 * переживать деплой, и запись в таблице переживает его без схемы и миграций
 * так же, как переживала в Netlify Blobs, только не привязана к одному
 * хостингу. Без базы (разработка без Postgres) -- запасной файл.
 *
 * Чего здесь нет намеренно: выдуманных событий. Если прошлого слепка нет --
 * а его нет при первом запуске и после смены сезона, -- дельта-новостей просто
 * не будет. Пустая лента честнее, чем «рекорд побит» про рекорд, который стоял
 * весь год.
 */

/** Рекорд сезона в том виде, в котором его достаточно помнить. */
export interface PulseRecord {
  /** `np` | `scoreboard` | `auto` | `tele` | `endgame` -- ключи из landing.ts. */
  key: string;
  value: number;
  teams: number[];
  eventCode: string;
  eventName: string | null;
  country: string | null;
  /** Дата турнира, на котором рекорд поставлен. */
  date: string | null;
}

/** Команда на верхних строках мирового рейтинга. */
export interface PulseLeader {
  teamNumber: number;
  name: string | null;
  country: string | null;
  place: number;
  npOpr: number | null;
}

export interface PulseSnapshot {
  season: number;
  /** Когда слепок снят. ISO, UTC. */
  takenAt: string;
  activeTeams: number | null;
  matchesPlayed: number | null;
  eventsCompleted: number | null;
  eventsTotal: number | null;
  records: PulseRecord[];
  leaders: PulseLeader[];
  /** Команды с опубликованным результатом по регионам провайдера. */
  regionTeams: Record<string, number>;
  /** Коды турниров, которые на момент слепка уже кончились. */
  completedEvents: string[];
  /**
   * Что изменилось по сравнению с предыдущим слепком -- замечено в тот момент,
   * когда этот слепок записывался.
   *
   * Это не дублирование: часть изменений видна только тому, у кого на руках
   * оба слепка, и видна ровно один раз. Смена лидера рейтинга -- событие
   * мгновенное: сравнив сегодняшнее состояние с сегодняшним слепком, его уже
   * не увидишь, потому что слепок к тому времени описывает то же самое. Чтобы
   * лента могла об этом сказать, замеченное сохраняется здесь вместе со
   * слепком, а не пересчитывается на каждый заход.
   *
   * Null -- слепок записан без предыдущего, сравнивать было не с чем.
   */
  observed: ObservedChanges | null;
}

/** Замеченное при записи слепка. Подмножество дельты, которое нужно помнить. */
export interface ObservedChanges {
  since: string | null;
  leaders: LeaderChange[];
  regionGrowth: { region: string; from: number; to: number; gain: number }[];
  teamGrowth: number | null;
}

const LOCAL_DIR = join(process.cwd(), '.data');

function keyFor(season: number): string {
  return `snapshot-${season}.json`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/**
 * Привести прочитанное к типу или отказаться целиком.
 *
 * Слепок пишет предыдущая версия кода, и поля в нём могут быть любыми. Чинить
 * его по частям здесь нечем: половина слепка -- это половина дельты, то есть
 * неверная новость. Поэтому либо он разбирается целиком, либо его нет.
 */
function parseSnapshot(value: unknown, season: number): PulseSnapshot | null {
  if (!isRecord(value)) return null;
  if (value.season !== season) return null;
  if (typeof value.takenAt !== 'string') return null;

  const numberOrNull = (raw: unknown): number | null =>
    typeof raw === 'number' && Number.isFinite(raw) ? raw : null;

  const records: PulseRecord[] = Array.isArray(value.records)
    ? value.records.flatMap((row) => {
        if (!isRecord(row) || typeof row.key !== 'string' || typeof row.value !== 'number') return [];
        return [
          {
            key: row.key,
            value: row.value,
            teams: Array.isArray(row.teams) ? row.teams.filter((n): n is number => typeof n === 'number') : [],
            eventCode: typeof row.eventCode === 'string' ? row.eventCode : '',
            eventName: typeof row.eventName === 'string' ? row.eventName : null,
            country: typeof row.country === 'string' ? row.country : null,
            date: typeof row.date === 'string' ? row.date : null,
          },
        ];
      })
    : [];

  const leaders: PulseLeader[] = Array.isArray(value.leaders)
    ? value.leaders.flatMap((row) => {
        const leader = parseLeader(row);
        return leader ? [leader] : [];
      })
    : [];

  const regionTeams: Record<string, number> = {};
  if (isRecord(value.regionTeams)) {
    for (const [code, count] of Object.entries(value.regionTeams)) {
      if (typeof count === 'number' && Number.isFinite(count)) regionTeams[code] = count;
    }
  }

  return {
    season,
    takenAt: value.takenAt,
    activeTeams: numberOrNull(value.activeTeams),
    matchesPlayed: numberOrNull(value.matchesPlayed),
    eventsCompleted: numberOrNull(value.eventsCompleted),
    eventsTotal: numberOrNull(value.eventsTotal),
    records,
    leaders,
    regionTeams,
    completedEvents: Array.isArray(value.completedEvents)
      ? value.completedEvents.filter((code): code is string => typeof code === 'string')
      : [],
    observed: parseObserved(value.observed),
  };
}

/** Замеченное при записи слепка. Не разобралось -- значит его нет. */
function parseObserved(value: unknown): ObservedChanges | null {
  if (!isRecord(value)) return null;

  const leaders: LeaderChange[] = Array.isArray(value.leaders)
    ? value.leaders.flatMap((row) => {
        if (!isRecord(row) || typeof row.place !== 'number') return [];
        const current = parseLeader(row.current);
        if (!current) return [];
        return [{ place: row.place, previous: parseLeader(row.previous), current }];
      })
    : [];

  const regionGrowth = Array.isArray(value.regionGrowth)
    ? value.regionGrowth.flatMap((row) => {
        if (!isRecord(row) || typeof row.region !== 'string') return [];
        const from = typeof row.from === 'number' ? row.from : 0;
        const to = typeof row.to === 'number' ? row.to : 0;
        const gain = typeof row.gain === 'number' ? row.gain : to - from;
        return gain > 0 ? [{ region: row.region, from, to, gain }] : [];
      })
    : [];

  return {
    since: typeof value.since === 'string' ? value.since : null,
    leaders,
    regionGrowth,
    teamGrowth: typeof value.teamGrowth === 'number' && value.teamGrowth > 0 ? value.teamGrowth : null,
  };
}

function parseLeader(value: unknown): PulseLeader | null {
  if (!isRecord(value) || typeof value.teamNumber !== 'number' || typeof value.place !== 'number') return null;
  return {
    teamNumber: value.teamNumber,
    name: typeof value.name === 'string' ? value.name : null,
    country: typeof value.country === 'string' ? value.country : null,
    place: value.place,
    npOpr: typeof value.npOpr === 'number' && Number.isFinite(value.npOpr) ? value.npOpr : null,
  };
}

export async function readSnapshot(season: number): Promise<PulseSnapshot | null> {
  const db = await liveDb();
  if (!db) return readLocalSnapshot(season);

  try {
    const row = await db.pulseSnapshot.findUnique({ where: { season } });
    return row ? parseSnapshot(row.data, season) : null;
  } catch (error) {
    console.warn('[pulse] readSnapshot failed:', error instanceof Error ? error.message : error);
    return null;
  }
}

export async function writeSnapshot(snapshot: PulseSnapshot): Promise<boolean> {
  const db = await liveDb();

  if (db) {
    try {
      // Prisma описывает колонку Json как InputJsonValue, а наш слепок под
      // него не подходит по форме, хотя им и является.
      const data = snapshot as unknown as Prisma.InputJsonValue;
      await db.pulseSnapshot.upsert({
        where: { season: snapshot.season },
        create: { season: snapshot.season, data },
        update: { data },
      });
      return true;
    } catch (error) {
      console.warn('[pulse] writeSnapshot failed:', error instanceof Error ? error.message : error);
      return false;
    }
  }

  const path = join(LOCAL_DIR, keyFor(snapshot.season));
  try {
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, JSON.stringify(snapshot, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

/** Запасной путь для разработки без базы: страницу надо уметь проверить без Postgres. */
async function readLocalSnapshot(season: number): Promise<PulseSnapshot | null> {
  try {
    const raw = await readFile(join(LOCAL_DIR, keyFor(season)), 'utf8');
    return parseSnapshot(JSON.parse(raw), season);
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Дельты
// ---------------------------------------------------------------------------

/** Рекорд, который был побит: что стояло и что стоит теперь. */
export interface RecordChange {
  key: string;
  previous: PulseRecord;
  current: PulseRecord;
  /** Насколько подняли планку. Всегда положительное. */
  gain: number;
}

/** Смена на вершине мирового рейтинга. */
export interface LeaderChange {
  place: number;
  previous: PulseLeader | null;
  current: PulseLeader;
}

export interface PulseDelta {
  /** Слепок, с которым сравнивали. Null -- сравнивать было не с чем. */
  since: string | null;
  records: RecordChange[];
  leaders: LeaderChange[];
  /** Турниры, кончившиеся между слепками. */
  finishedEvents: string[];
  /** Прирост команд с результатом по регионам, только положительный. */
  regionGrowth: { region: string; from: number; to: number; gain: number }[];
  /** Прирост команд сезона в мире. */
  teamGrowth: number | null;
}

export const EMPTY_DELTA: PulseDelta = {
  since: null,
  records: [],
  leaders: [],
  finishedEvents: [],
  regionGrowth: [],
  teamGrowth: null,
};

/**
 * Что изменилось между двумя слепками.
 *
 * Рекорд считается побитым только когда он вырос: провайдер иногда
 * пересчитывает матч, и снижение планки -- это исправление данных, а не
 * новость. То же с рейтингом и числом команд.
 */
export function diffSnapshots(previous: PulseSnapshot | null, current: PulseSnapshot): PulseDelta {
  if (!previous) return { ...EMPTY_DELTA, since: null };

  const before = new Map(previous.records.map((row) => [row.key, row]));
  const records: RecordChange[] = [];
  for (const row of current.records) {
    const was = before.get(row.key);
    if (!was || row.value <= was.value) continue;
    records.push({ key: row.key, previous: was, current: row, gain: row.value - was.value });
  }

  const wasLeader = new Map(previous.leaders.map((row) => [row.place, row]));
  const leaders: LeaderChange[] = [];
  for (const row of current.leaders) {
    // Только первое место: смена на двенадцатом -- это рябь, а не новость.
    if (row.place !== 1) continue;
    const was = wasLeader.get(row.place) ?? null;
    if (was && was.teamNumber === row.teamNumber) continue;
    leaders.push({ place: row.place, previous: was, current: row });
  }

  const known = new Set(previous.completedEvents);
  const finishedEvents = current.completedEvents.filter((code) => !known.has(code));

  const regionGrowth = Object.entries(current.regionTeams)
    .map(([region, to]) => {
      const from = previous.regionTeams[region] ?? 0;
      return { region, from, to, gain: to - from };
    })
    .filter((row) => row.gain > 0)
    .sort((a, b) => b.gain - a.gain);

  const teamGrowth =
    current.activeTeams !== null && previous.activeTeams !== null
      ? current.activeTeams - previous.activeTeams
      : null;

  return {
    since: previous.takenAt,
    records,
    leaders,
    finishedEvents,
    regionGrowth,
    teamGrowth: teamGrowth !== null && teamGrowth > 0 ? teamGrowth : null,
  };
}
