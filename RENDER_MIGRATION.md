# Сайт на Render.com

Хостинг -- Render, база -- Prisma Postgres (prisma.io). Базы на самом Render нет.
Настройки лежат в `render.yaml`: сайт и два задания, которые обновляют данные
(`/api/scan` раз в час по всему сезону и раз в 10 минут по идущим турнирам).

## Запуск

1. **Регион базы** -- Сингапур, `ap-southeast-1` (Prisma Console -> проект -> Settings -> Region,
   проверено 28.12.2026). В `render.yaml` стоит `singapore`; перенести сайт потом нельзя.
2. **Код** -- в ветке `main` репозитория `ftcanalyticskz-collab/ftc-analytics`.
3. **Render** -> New -> Blueprint -> этот репозиторий. Он спросит:

   | Имя | Откуда взять |
   |---|---|
   | `DATABASE_URL` | Prisma Console -> Connect, Connection pooling включён (`pooled.db.prisma.io`), в конец добавить `&connection_limit=5&pool_timeout=20&connect_timeout=10` |
   | `DATABASE_URL_UNPOOLED` | там же, Connection pooling выключен (`db.prisma.io`) |
   | `FTC_EVENTS_USERNAME`, `FTC_EVENTS_TOKEN` | доступ к FIRST Events API |
   | `ADMIN_PASSWORD` | придумать длинный: им открывается `/en/admin` |

   `CRON_SECRET` создаётся сам, задания берут его у сайта.
4. **Проверить** на адресе `*.onrender.com`: главная, турнир, команда. В журнале
   задания `ftc-analytics-scan` должно быть `[scan] 200`.
5. **Домен** `ftcanalytics.kz`: Render -> сайт -> Settings -> Custom Domains
   покажет записи. Их вносить уже в Cloudflare, см. следующий раздел.

Если сервис `ftc-analytics` уже создан руками, Blueprint применит настройки к нему,
но регион останется прежним.

## Бесплатный пробный запуск ($0)

Сайт засыпает через 15 минут без посетителей и просыпается около минуты. Render
может остановить его за частые обращения к внешней базе. Для настоящего запуска -- `render.yaml`.

1. Render -> New -> Blueprint -> репозиторий, **Blueprint Path**: `render.free.yaml`. Внизу должно быть `$0`.
2. Вписать те же пять значений, что в разделе «Запуск», и нажать Deploy Blueprint.
3. Обновление данных: Render -> сайт -> Environment -> скопировать `CRON_SECRET`; GitHub -> репозиторий ->
   Settings -> Secrets and variables -> Actions: секрет `CRON_SECRET` и переменная `SITE_URL`
   (`https://<сервис>.onrender.com`, без косой в конце). Проверка: Actions -> Season scan -> Run workflow.
4. Переход на платный: в Blueprint сменить путь на `render.yaml`, удалить переменную `SITE_URL`.

## Cloudflare перед сайтом (план Free)

Делать после того, как сайт открывается на `*.onrender.com`. Порядок важен.

1. **Cloudflare** -> Add a domain -> `ftcanalytics.kz` -> Free. Сверить найденные записи
   с hoster.kz. Почта: `MX` -> `mail.ftcanalytics.kz`, запись `mail` и оба `TXT`
   (SPF, google-site-verification) должны остаться, `mail` -- **DNS only** (серое облако),
   иначе почта перестанет приходить.
2. Старые `A` для `@` и `www` (`216.198.79.1`, это Vercel) заменить на `CNAME` ->
   `<сервис>.onrender.com`, пока **DNS only**. Записей `AAAA` быть не должно.
3. **hoster.kz** -> домен -> NS-серверы: вписать два, которые дал Cloudflare.
4. **Render** -> Custom Domains -> Verify, дождаться сертификата. Только потом в Cloudflare
   SSL/TLS -> **Full**, а у `@` и `www` включить **Proxied** (оранжевое облако).
5. **Правила** (Security -> Security rules):

   | Вид | Условие | Действие |
   |---|---|---|
   | Custom | `starts_with(http.request.uri.path, "/api/scan") or starts_with(http.request.uri.path, "/api/pulse") or starts_with(http.request.uri.path, "/api/diag")` | Block |
   | Custom | `http.request.uri.path contains "/admin" and not starts_with(http.request.uri.path, "/api/")` | Managed Challenge |
   | Custom | `ends_with(http.request.uri.path, ".php") or http.request.uri.path contains "/wp-" or http.request.uri.path contains "/.env" or http.request.uri.path contains "/.git"` | Block |
   | Rate limiting | `starts_with(http.request.uri.path, "/api/") and not starts_with(http.request.uri.path, "/api/avatar/")` | 100 запросов за 10 с с одного IP -> Block на 10 с |

   Задания Render ходят по внутренней сети, поэтому первое правило им не мешает.
6. **Bot Fight Mode** включить. Rocket Loader, Email Address Obfuscation и Web Analytics
   выключить: они вставляют в страницу свои скрипты.
7. **Кэш** (Caching -> Cache Rules): `starts_with(http.request.uri.path, "/en/") and not http.request.uri.path contains "/admin"`
   -> Eligible for cache, Edge TTL «Use cache-control header if present, bypass cache if not».
   Сайт сам говорит, сколько хранить страницу. Меньше нагрузка и трафик Render.
8. **Закрыть обход:** Render -> Settings -> Custom Domains -> Render Subdomain -> **Disabled**.
   Без этого сайт можно атаковать мимо Cloudflare по адресу `onrender.com`.

При атаке: Cloudflare -> Overview -> **Under Attack Mode**, после атаки выключить.

## Деньги в месяц (цены проверены 28.12.2026)

| Что | Минимум | Когда нужно больше |
|---|---|---|
| Render, план Hobby | $0 | -- |
| Сайт `0.5c-512mb` | $7 | `1c-2g`, $25: если Render пишет «out of memory» или сайт медленный |
| Cloudflare Free | $0 | -- |
| Два задания | $2 | минимум $1 за каждое |
| Трафик | 5 ГБ бесплатно | $0.15 за ГБ |
| Prisma | Free $0: 200 тысяч операций | Starter $10: 1 млн операций и ежедневные копии |

На Free при 200 тысячах операций база перестаёт отвечать до следующего месяца
(один раз даётся сутки отсрочки). Для живого сайта с обновлением раз в 10 минут
этого может не хватить: брать Starter и поставить Spend limit.

## Структура базы

`prebuild` запускает `prisma db push`: он только добавляет недостающее и
отказывается от изменений, которые теряют данные. На 28.12.2026 база и код
совпадают, менять нечего.

## Если что-то не так

- Сборка сломалась -- Render оставляет прежнюю версию.
- Новая версия плохая -- Render -> Deploys -> Rollback.
- Данные не обновляются -- журнал заданий; `401` значит, что `CRON_SECRET` разный.
