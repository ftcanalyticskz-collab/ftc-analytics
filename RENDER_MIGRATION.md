# Перенос на Render.com -- чек-лист

Подготовлено: `render.yaml`, `scripts/render-cron-pulse.mjs`. Ничего из
этого ещё не задеплоено, аккаунт не создан, DNS не трогали -- см. ниже, что
сделать руками.

## Что не нужно трогать

- **`src/lib/pulse.ts`** -- слепок сезона уже переехал с Netlify Blobs на
  Postgres/Prisma в этой же сессии ранее; `render.yaml` ссылается на ту же
  модель `PulseSnapshot`, отдельного шага для неё здесь нет.
- **Кэш `/api/avatar/*`** -- в `netlify.toml` есть блок `[[headers]]`, но он
  дублирует то, что `src/app/api/avatar/[team]/route.ts` и так ставит сама
  на каждый ответ (`Cache-Control` с `max-age`/`s-maxage` для каждой ветки).
  На Render `[[headers]]` из `netlify.toml` просто не действует -- и не
  нужен, маршрут уже кэшируется правильно без него. Менять нечего.
- **`outputFileTracingIncludes` в `next.config.mjs`** (логотипы команд,
  снимок мирового рейтинга) -- решает проблему трассировки serverless-бандла,
  которой на Render нет: контейнер несёт весь репозиторий. Можно оставить как
  есть, мешать не будет.

## `render.yaml`

Два сервиса на одной базе:

- **`ftc-analytics`** (web) -- `npm ci && npm run build` / `npm run start`.
  `package.json`'s `prebuild` (`prisma db push --skip-generate`) сам накатит
  схему на первом деплое и на каждом следующем.
- **`ftc-analytics-pulse`** (cron, `*/15 * * * *`) -- замена
  `netlify/functions/pulse.mjs`: дёргает `/api/pulse` через
  `scripts/render-cron-pulse.mjs`.
- **`ftc-analytics-db`** (Postgres, тариф Starter) -- `DATABASE_URL` и
  `DATABASE_URL_UNPOOLED` смотрят на один и тот же connection string: у
  Render Postgres нет отдельного pgbouncer-пулера, как у Neon, делить незачем.

## Переменные окружения -- что завести в дашборде Render руками

`render.yaml` сам заводит `DATABASE_URL`/`DATABASE_URL_UNPOOLED` (из базы),
`CRON_SECRET` (генерируется) и `NEXT_PUBLIC_SITE_URL`. Остальное -- вручную,
значения взять из текущих переменных Netlify (Site settings -> Environment
variables) или от провайдеров заново:

**Нужны для реальной работы:**
- `FTC_EVENTS_USERNAME`, `FTC_EVENTS_TOKEN` -- официальный провайдер FTC
  Events; без них сайт падает на зеркало FTC Scout и теряет официальные
  Awards/Alliance-selection.
- `ADMIN_PASSWORD` -- вход в `/api/admin` (правки турниров, логотипы).

**Опциональны, в коде есть безопасный дефолт (можно не заводить сразу):**
- `YOUTUBE_API_KEY`, `NEXT_PUBLIC_INSTAGRAM_URL`, `NEXT_PUBLIC_WHATSAPP_URL`,
  `NEXT_PUBLIC_REPORT_URL`, `NEXT_PUBLIC_YOUTUBE_URL`,
  `NEXT_PUBLIC_TELEGRAM_URL`, `NEXT_PUBLIC_DISCORD_URL`,
  `NEXT_PUBLIC_CONTACT_EMAIL`, `NEXT_PUBLIC_DEFAULT_TEAM`, `FTC_SEASON`,
  `FTC_EVENTS_BASE_URL`, `FTC_SCOUT_REST_URL`, `FTC_SCOUT_GRAPHQL_URL`,
  `LIVE_TTL_SECONDS`, `STATIC_TTL_SECONDS`, `REGISTRY_TTL_SECONDS`,
  `PROVIDER_CONCURRENCY`.

**Не переносятся -- платформенные, Netlify/Vercel-специфичные:**
- `URL`, `DEPLOY_PRIME_URL` (только в старой `netlify/functions/pulse.mjs`,
  замена -- `RENDER_EXTERNAL_URL`/`APP_URL` в `scripts/render-cron-pulse.mjs`).
- `VERCEL_*` (`VERCEL_URL`, `VERCEL_DEPLOYMENT_ID`,
  `VERCEL_GIT_COMMIT_SHA`, `VERCEL_PROJECT_PRODUCTION_URL`) -- используются
  только как косметика (бейдж версии сборки и т.п.); на Render просто не
  заполнятся, сайт не ломается, но бейдж будет пустым -- мелочь, можно
  поправить отдельно, если захочется.

## Шаги, которые остаются за пользователем (не делать из агента)

1. Создать аккаунт/команду на Render, подключить репозиторий.
2. Применить `render.yaml` (Blueprint), выбрать тариф Starter и там, где
   `plan: starter` в файле -- подтвердить оплату.
3. Вручную проставить секреты из списка выше во всех сервисах.
4. Проверить, что `ftc-analytics-pulse`'s `CRON_SECRET` совпадает с
   `ftc-analytics`'s (Render не делится сгенерированными значениями между
   сервисами).
5. Прогнать сайт на выданном Render-поддомене, сверить с текущим
   продакшеном.
6. DNS-переключение `ftcanalytics.kz` на Render -- будет окно даунтайма на
   время распространения; делать в заранее согласованное время.
7. После переключения -- снести `netlify.toml`, `netlify/functions/pulse.mjs`,
   devDependency `@netlify/plugin-nextjs` и Netlify-сайт отдельным коммитом,
   не раньше, чем DNS подтвердится.
