# Перенос FTC Analytics на Cloudflare Pages

Аудит проекта на 17 ноября 2026, коммит в `C:\Users\Aldos\OneDrive\Desktop\analitic`.

---

## 0. Сначала — то, что важнее самого переезда

**Лимиты сожгло не то, что мы на Vercel, а то, что у нас 29 страниц с `force-dynamic`
и кэш только в памяти процесса.** Каждый заход на любую страницу — это вызов
функции, и каждый холодный инстанс заново идёт в FTC Scout. Переезд на Cloudflare
сам по себе это не чинит: там будет ровно столько же вызовов.

Второе: **на бесплатном плане Cloudflare у Worker'а 10 мс CPU на запрос.** SSR
страницы нашего размера (рейтинг на 50 строк, recharts, i18n-словарь) — это
десятки миллисекунд CPU. То есть бесплатный план Cloudflare нам, скорее всего,
не подойдёт, понадобится Workers Paid — $5/мес против $20 за Vercel Pro. Выигрыш
есть, но «бесплатно» не будет. Эту цифру стоит проверить замером перед переездом:
`wrangler pages dev` показывает CPU time в логах.

Поэтому порядок такой: **сначала пункт 3 (кэширование) — он снимает 80–90 %
вызовов и может вообще снять вопрос о переезде. Потом пункты 1–2, если всё равно
переезжаем.**

---

## 1. Что блокирует edge-рантайм прямо сейчас

| Блокер | Где | Что с этим делать |
|---|---|---|
| Prisma с TCP-движком | `src/lib/db.ts`, `src/lib/persistence.ts`, `api/watchlist`, `api/upload-schedule`, `hub/page.tsx`, `teams/[number]/page.tsx` | Driver adapter `@prisma/adapter-neon` (Neon по HTTP) |
| `node:fs` / `node:path` | `src/app/api/avatar/[team]/route.ts` | Манифест логотипов на сборке + `fetch` статики |
| `pdf-parse`, `tesseract.js` | `src/app/api/upload-schedule/route.ts` | На Workers не поедет. Отключить или вынести |
| `Buffer` | `providers/ftcEvents.ts:112`, avatar, upload | Работает при `nodejs_compat` |
| `next/image` | `src/components/Flag.tsx`, `src/middleware.ts` | Проверить: оптимизатор на Pages не работает без кастомного лоадера |

Cron'ов нет — `vercel.json` пустой, так что Cron Triggers не нужны.

---

## 2. Файлы, которые надо изменить

```
package.json                              деп-ы и скрипты сборки
wrangler.toml                             новый
next.config.mjs                           убрать трассировку файлов, добавить dev-платформу
prisma/schema.prisma                      previewFeatures = ["driverAdapters"]
src/lib/db.ts                             Neon adapter вместо new PrismaClient()
src/lib/cache.ts                          второй ярус: Cloudflare Cache API
src/lib/providers/ftcScout.ts             убрать cache: 'no-store'
src/app/api/avatar/[team]/route.ts        без fs
scripts/gen-logo-manifest.mjs             новый, генерирует манифест логотипов
src/app/api/upload-schedule/route.ts      исключить из edge-сборки
src/app/**/{page,route}.tsx               + export const runtime = 'edge'
```

---

## 3. Кэширование — делаем первым

### 3.1 `src/lib/providers/ftcScout.ts`

Сейчас во всех пяти местах стоит `cache: 'no-store'`. Это было сознательно (см.
комментарий в `src/lib/cache.ts`): кэш Next на Vercel переживал деплой, и сайт
после релиза показывал старые цифры. Но платим за это тем, что каждый холодный
инстанс идёт в сеть.

Правильное решение — не `no-store`, а кэш с ключом, в который входит версия
деплоя. Тогда релиз автоматически инвалидирует всё:

```ts
// src/lib/providers/ftcScout.ts — заменить все пять вхождений
const response = await fetch(config.ftcScout.graphqlUrl, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', 'User-Agent': USER_AGENT },
  body: JSON.stringify({ query, variables }),
  // Кэшируем в общем кэше платформы на время TTL. Ключ неявно включает тело
  // запроса; деплой инвалидирует всё через BUILD_ID в cacheTag ниже.
  next: { revalidate: config.ttl.live, tags: ['ftcscout'] },
});
```

### 3.2 `src/lib/cache.ts` — второй ярус поверх памяти

На Workers каждый изолят держит свою `Map`, и их много. Cloudflare Cache API
общий для всего дата-центра — это и есть замена «кэша Vercel», которая при этом
ничего не стоит.

```ts
/**
 * Общий ярус кэша: Cache API Cloudflare.
 *
 * Память изолята живёт секунды и у каждого изолята своя. Cache API общий на
 * дата-центр и переживает перезапуск, поэтому первый запрос в регионе идёт в
 * провайдера, а остальные — нет. Ключ содержит идентификатор сборки, так что
 * релиз начинается с холодного кэша и сразу говорит правду.
 */
const BUILD = process.env.NEXT_PUBLIC_BUILD_ID ?? 'dev';

function cacheUrl(key: string): string {
  return `https://cache.internal/${BUILD}/${encodeURIComponent(key)}`;
}

async function edgeGet<T>(key: string): Promise<T | undefined> {
  const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!store) return undefined;

  try {
    const hit = await store.match(cacheUrl(key));
    return hit ? ((await hit.json()) as T) : undefined;
  } catch {
    return undefined;
  }
}

async function edgeSet<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
  const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  if (!store) return;

  try {
    await store.put(
      cacheUrl(key),
      new Response(JSON.stringify(value), {
        headers: { 'Content-Type': 'application/json', 'Cache-Control': `max-age=${ttlSeconds}` },
      }),
    );
  } catch {
    // Кэш — ускорение, а не источник правды: молча продолжаем.
  }
}
```

И в существующем `cached()` — сначала память, потом edge, потом провайдер:

```ts
export async function cached<T>(
  key: string,
  ttlSeconds: number,
  build: () => Promise<T>,
  ttlFor?: (value: T) => number,
): Promise<T> {
  const hot = cacheGet<T>(key);
  if (hot !== undefined) return hot;

  const shared = await edgeGet<T>(key);
  if (shared !== undefined) {
    cacheSet(key, shared, ttlSeconds);
    return shared;
  }

  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;

  const task = build()
    .then(async (value) => {
      const ttl = ttlFor ? ttlFor(value) : ttlSeconds;
      cacheSet(key, value, ttl);
      await edgeSet(key, value, ttl);
      return value;
    })
    .finally(() => inflight.delete(key));

  inflight.set(key, task);
  return task;
}
```

### 3.3 Страницы: `force-dynamic` → `revalidate`

29 страниц объявлены `force-dynamic`. Реально динамических среди них — те, что
читают куки сезона и язык. Остальным хватит ISR:

```ts
// было
export const dynamic = 'force-dynamic';

// стало — для /records, /robogame-guide, /about, /api-docs, /legal
export const revalidate = 900;
```

Страницы, которым `force-dynamic` действительно нужен (куки): `/`, `/teams`,
`/events`, `/hub`, `/my-team`, `/predictions`.

---

## 4. Cloudflare: конфигурация

### 4.1 `wrangler.toml` (новый файл)

```toml
name = "ftc-analytics"
compatibility_date = "2026-11-01"
compatibility_flags = ["nodejs_compat"]
pages_build_output_dir = ".vercel/output/static"

[vars]
NEXT_PUBLIC_SITE_URL = "https://celestial.org.kz"

# DATABASE_URL, FTC_EVENTS_USERNAME, FTC_EVENTS_TOKEN, YOUTUBE_API_KEY
# задаются секретами:  wrangler pages secret put DATABASE_URL
```

### 4.2 `package.json` — изменения

```jsonc
{
  "scripts": {
    "pages:build": "npx @cloudflare/next-on-pages",
    "preview": "npm run pages:build && wrangler pages dev .vercel/output/static --compatibility-flags=nodejs_compat",
    "deploy": "npm run pages:build && wrangler pages deploy .vercel/output/static",
    "logos:manifest": "node scripts/gen-logo-manifest.mjs",
    "prebuild": "npm run logos:manifest"
  },
  "dependencies": {
    "@prisma/adapter-neon": "^6.1.0",
    "@neondatabase/serverless": "^0.10.4"
  },
  "devDependencies": {
    "@cloudflare/next-on-pages": "^1.13.12",
    "wrangler": "^3.90.0",
    "vercel": "^39.0.0"
  }
}
```

`vercel` в devDependencies — не ошибка: `next-on-pages` собирает через
`vercel build`, ему нужен этот пакет локально.

### 4.3 `next.config.mjs`

```js
import { setupDevPlatform } from '@cloudflare/next-on-pages/next-dev';

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // На Cloudflare трассировка файлов не используется: статику раздаёт Pages,
  // а серверной файловой системы нет вовсе.
  experimental: {
    optimizePackageImports: ['recharts', 'framer-motion'],
  },
  images: {
    // Оптимизатор Next на Pages не работает — отдаём как есть.
    unoptimized: true,
  },
};

// Локальный `next dev` получает те же привязки, что и прод (KV, Cache API).
if (process.env.NODE_ENV === 'development') {
  await setupDevPlatform();
}

export default nextConfig;
```

Убрано: `outputFileTracingRoot`, `outputFileTracingIncludes`,
`serverExternalPackages` — всё три относятся к Node-сборке Vercel.

---

## 5. База: Prisma через Neon HTTP

### 5.1 `prisma/schema.prisma`

```prisma
generator client {
  provider        = "prisma-client-js"
  previewFeatures = ["driverAdapters"]
}
```

### 5.2 `src/lib/db.ts` — целиком

```ts
import { Pool } from '@neondatabase/serverless';
import { PrismaNeon } from '@prisma/adapter-neon';
import { PrismaClient } from '@prisma/client';
import { config } from './config';

/**
 * Prisma поверх Neon по HTTP.
 *
 * Обычный движок Prisma — нативный бинарник и TCP-сокет; ни того, ни другого
 * на Workers нет. Driver adapter отдаёт запросы драйверу Neon, который ходит
 * по HTTP, и это единственный способ держать ту же схему на edge.
 *
 * Клиент создаётся на изолят, а не на запрос: изолят живёт несколько запросов,
 * и новый пул на каждый из них — лишнее рукопожатие.
 */
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient | null };

export function getDb(): PrismaClient | null {
  if (!config.database.enabled) return null;
  if (globalForPrisma.prisma !== undefined) return globalForPrisma.prisma;

  try {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL });
    const adapter = new PrismaNeon(pool);
    globalForPrisma.prisma = new PrismaClient({ adapter });
  } catch (error) {
    console.warn('[db] Prisma on Neon unavailable; continuing without persistence.', error);
    globalForPrisma.prisma = null;
  }

  return globalForPrisma.prisma ?? null;
}
```

`require('@prisma/client')` из текущей версии надо убрать — на edge нет CommonJS.

---

## 6. Аватары без файловой системы

### 6.1 `scripts/gen-logo-manifest.mjs` (новый)

```js
/**
 * Список логотипов, положенных в public/team-logos.
 *
 * На Workers нет файловой системы, а узнать «есть ли файл для команды 32728»
 * надо до того, как отдавать картинку. Манифест собирается на сборке, и роут
 * вместо `readFile` смотрит в него.
 */
import { readdir, writeFile, mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const dir = join(process.cwd(), 'public', 'team-logos');
let files = [];
try {
  files = await readdir(dir);
} catch {
  // Папки может не быть — это нормально.
}

const map = {};
for (const name of files) {
  const match = name.match(/^(\d+)\.(png|jpg|jpeg|webp|svg|gif)$/i);
  if (match) map[match[1]] = name;
}

await mkdir(join(process.cwd(), 'src', 'generated'), { recursive: true });
await writeFile(
  join(process.cwd(), 'src', 'generated', 'team-logos.ts'),
  `/** Сгенерировано scripts/gen-logo-manifest.mjs. Не править руками. */\n` +
    `export const TEAM_LOGOS: Record<string, string> = ${JSON.stringify(map, null, 2)};\n`,
  'utf8',
);

console.log(`team logos: ${Object.keys(map).length}`);
```

### 6.2 `src/app/api/avatar/[team]/route.ts` — заменить начало файла

```ts
import { NextResponse } from 'next/server';
import * as events from '@/lib/providers/ftcEvents';
import { teamPhotoUrl } from '@/lib/social';
import { TEAM_LOGOS } from '@/generated/team-logos';

export const runtime = 'edge';
export const dynamic = 'force-dynamic';

const TYPES: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  svg: 'image/svg+xml',
  gif: 'image/gif',
};

/**
 * Логотип команды, если он положен в public/team-logos.
 *
 * Файловой системы на Workers нет, поэтому берём его тем же путём, которым
 * его получил бы браузер — запросом к собственной статике. Pages отдаёт её
 * из своего CDN, так что это не вызов функции.
 */
async function localLogo(
  teamNumber: number,
  origin: string,
): Promise<{ body: ArrayBuffer; type: string } | null> {
  const name = TEAM_LOGOS[String(teamNumber)];
  if (!name) return null;

  const response = await fetch(new URL(`/team-logos/${name}`, origin));
  if (!response.ok) return null;

  const extension = name.split('.').pop()!.toLowerCase();
  return { body: await response.arrayBuffer(), type: TYPES[extension] ?? 'image/png' };
}
```

Дальше по файлу `localLogo(teamNumber)` → `localLogo(teamNumber, request.url)`,
а `Buffer.from(encoded, 'base64')` → `Uint8Array.from(atob(encoded), (c) => c.charCodeAt(0))`.

---

## 7. Загрузка расписания — решение нужно принять

`src/app/api/upload-schedule/route.ts` тянет `pdf-parse` (использует `fs`) и
`tesseract.js` (WASM + воркеры Node). На Workers ни то, ни другое не поедет, и
сборка `next-on-pages` упадёт на этом роуте.

Варианты, по убыванию разумности:

1. **Выключить фичу на время переезда.** Роут удалить, кнопку загрузки скрыть.
   Судя по использованию — это админская функция, не пользовательская.
2. **Оставить на Vercel.** Один роут на бесплатном Hobby-проекте никаких лимитов
   не сожжёт; основной сайт на Cloudflare проксирует на него.
3. **Переписать на Cloudflare Workers AI / внешний сервис OCR.** Дороже всего по
   времени.

Пока решение не принято, в `next.config.mjs` его исключать нельзя — `next-on-pages`
требует edge для *всех* роутов. Это блокирующий пункт.

---

## 8. `export const runtime = 'edge'` — во все роуты и динамические страницы

```bash
# Проверить, где ещё не стоит:
grep -rLn "runtime = 'edge'" src/app --include=route.ts --include=route.tsx
grep -rLn "runtime = 'edge'" src/app --include=page.tsx
```

В каждый файл, первой строкой после импортов:

```ts
export const runtime = 'edge';
```

Исключение — `src/app/api/upload-schedule/route.ts` (см. пункт 7).

---

## 9. Порядок работ

1. Пункт 3 целиком, на Vercel. Замерить `/api/diag` и счётчик вызовов за сутки.
2. Если вызовы упали в разы — остановиться и никуда не переезжать.
3. Если всё равно переезжаем: пункты 4–6, решение по пункту 7, затем 8.
4. `npm run preview` локально, замерить CPU time в логах wrangler.
5. Перевести DNS: A-запись `celestial.org.kz` с `216.198.79.1` на Cloudflare Pages
   (CNAME на `<project>.pages.dev`). **MX, SPF и google-site-verification в зоне
   hoster.kz не трогать** — на домене живёт почта Google Workspace.
