import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import type { MatchCard } from './cards';

/**
 * То, что сайт знает про турнир, но чего не публикует ни один провайдер.
 *
 * Трансляция у FTC Events есть не всегда: в Казахстане её чаще объявляют в
 * чате организаторов, чем заводят в систему. Жёлтые и красные карточки не
 * публикуются вовсе -- ни FTC Events, ни FTC Scout не отдают их полем, только
 * дисквалификацию по итогу. И то и другое знает человек в зале, поэтому и
 * вводится человеком, на закрытой паролем странице, а не выдумывается
 * сайтом.
 *
 * Хранилище -- Netlify Blobs: база данных на живом сайте не настроена, а
 * переживать деплой эти записи обязаны. Локально вместо него файл, чтобы
 * страницу можно было проверить без облака.
 */

export type { CardKind, MatchCard } from './cards';

export interface EventOverride {
  /** Ссылка на трансляцию, если организаторы дали её мимо FTC Events. */
  stream?: string | null;
  /** Карточки по ключу матча: `qualification-0-12`. */
  cards?: Record<string, MatchCard[]>;
}

export interface AdminData {
  events: Record<string, EventOverride>;
  updatedAt: string | null;
}

const EMPTY: AdminData = { events: {}, updatedAt: null };

const STORE = 'ftc-admin';
const KEY = 'overrides.json';

/** Локальный файл для разработки: в облаке он не используется. */
const LOCAL = join(process.cwd(), '.data', 'admin.json');

/**
 * Blobs доступны только внутри функции Netlify.
 *
 * Модуль грузится и на машине разработчика, где `getStore` бросает «The
 * environment has not been configured to use Netlify Blobs», поэтому вызов
 * всегда в try, а не по флагу: флаг пришлось бы угадывать.
 */
async function blobStore() {
  const { getStore } = await import('@netlify/blobs');
  return getStore({ name: STORE, consistency: 'strong' });
}

function normalize(value: unknown): AdminData {
  if (!value || typeof value !== 'object') return EMPTY;
  const raw = value as Partial<AdminData>;
  return {
    events: raw.events && typeof raw.events === 'object' ? raw.events : {},
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : null,
  };
}

export async function readAdminData(): Promise<AdminData> {
  try {
    const store = await blobStore();
    const value = await store.get(KEY, { type: 'json' });
    return normalize(value);
  } catch {
    // Не облако -- читаем файл.
  }

  try {
    return normalize(JSON.parse(await readFile(LOCAL, 'utf8')));
  } catch {
    return EMPTY;
  }
}

export async function writeAdminData(next: AdminData): Promise<boolean> {
  const body = { ...next, updatedAt: new Date().toISOString() };

  try {
    const store = await blobStore();
    await store.setJSON(KEY, body);
    return true;
  } catch {
    // Не облако -- пишем файл.
  }

  try {
    await mkdir(dirname(LOCAL), { recursive: true });
    await writeFile(LOCAL, JSON.stringify(body, null, 2), 'utf8');
    return true;
  } catch {
    return false;
  }
}

/** Что админ задал для одного турнира. Пустой объект, когда ничего. */
export async function getEventOverride(code: string): Promise<EventOverride> {
  const data = await readAdminData();
  return data.events[code.toUpperCase()] ?? {};
}

/**
 * Заменить запись одного турнира.
 *
 * Целиком, а не по полю: правит её один человек с одной страницы, и слияние
 * частей добавило бы случаев, которых здесь не бывает.
 */
export async function saveEventOverride(code: string, patch: EventOverride): Promise<boolean> {
  const key = code.toUpperCase();
  const data = await readAdminData();
  const next: AdminData = {
    ...data,
    events: { ...data.events, [key]: { ...data.events[key], ...patch } },
  };
  return writeAdminData(next);
}

