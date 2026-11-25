# Интро-ролик FTC Analytics

**Файлы**

- `ftc-analytics-intro.mp4` — ролик, 1080×1920, 66 с, 30 к/с, 22 МБ, без звука.
- `ftc-analytics-cover.jpg` — обложка (кадр с логотипом и адресом).
- `ftc-analytics-frame.jpg` — кадр из начала, для карусели или поста.

Ролик живёт страницей `/intro`; mp4 снят с неё и пересобирается в любой момент
теми же двумя командами (см. ниже).

---

## Текст к публикации — русский

Мы считаем FTC.

Рейтинг команд по миру, стране и региону. Турниры: расписание, ранги, награды.
Разведка на альянс-селекшн. Кто выходит дальше — по очкам из мануала FIRST.
Прогноз на матч с измеренной погрешностью. Рекорды сезона. Таймер матча со
звуком с поля. Гид по игре.

Всё из официальных источников — FTC Events и FTC Scout.

Бесплатно, без регистрации: ftc-analytics-kz.netlify.app

Сделано командой 32728 Celestial 🇰🇿

#FTC #FIRSTTech #FTC2026 #DECODE #robotics #Kazakhstan #FTCScouting

---

## Текст к публикации — английский

We count FTC.

Team rating worldwide, by country and region. Events: schedule, rankings,
awards. Scouting for alliance selection. Who advances — by the FIRST manual's
points. Match forecasts with a measured error. Season records. A match timer
with the sound from the field. The game guide.

All from the official sources — FTC Events and FTC Scout.

Free, no sign-up: ftc-analytics-kz.netlify.app

Built by team 32728 Celestial 🇰🇿

#FTC #FIRSTTech #FTC2026 #DECODE #robotics #FTCScouting

---

## Как пересобрать ролик

Нужен работающий сайт на `localhost:3000` (`npm run build`, затем
`npx next start -p 3000`).

Снять кадры:

    node "C:\Users\Aldos\AppData\Local\Temp\claude\bbe3c22480895618\40e5f6db-e6b8-437c-a287-3b7647262718\scratchpad\capture.mjs" "http://localhost:3000/intro?lang=en&event=KZBUQ&controls=off&hold=4000&home=ftc-analytics-kz.netlify.app" 72

Собрать файл:

    node "C:\Users\Aldos\AppData\Local\Temp\claude\bbe3c22480895618\40e5f6db-e6b8-437c-a287-3b7647262718\scratchpad\assemble.mjs" "C:\Users\Aldos\OneDrive\Desktop\analitic\ftc-analytics-intro.mp4" 66

Эти два файла лежат во временной папке сессии — её может вычистить перезагрузка.
Если понадобятся надолго, перенеси их в репозиторий.

Сцены ролика и их подписи — в `src/lib/intro.ts`; длительность сцены и концовки
там же, в `SCENE_MS` и `ENDING_MS`. После правки сцен пересобери сайт и сними
заново.
