'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SCORING } from '@/lib/biobuzz';
import { Panel, cx } from './ui';

/**
 * Таймер матча и счёт по мануалу, на одной странице.
 *
 * Двумя половинами, потому что за табло так и работают: один человек ведёт
 * время, другой считает. Разносить это по разным страницам -- значит
 * заставлять переключаться между ними в те секунды, когда некогда.
 *
 * Длительности из раздела 9: автономка 30 секунд, пауза 8, драйверский
 * период 120. Звуковые сигналы -- из таблицы 9-1, и они синтезируются, а не
 * лежат файлами: так страница не тянет мегабайты и звучит одинаково всюду.
 *
 * Очки считаются из той же таблицы 10-2, что напечатана в гиде по игре:
 * второго списка значений в проекте нет, и разойтись им негде.
 */
const AUTO = 30;
const TRANS = 8;
const TELE = 120;

/** Секунда, на которой включается владение FLOWER (раздел 9-1). */
const FLOWER_AT = 60;

/** Последние двадцать секунд -- отдельный сигнал и отдельная подпись. */
const FINAL = 20;

/**
 * Сколько видео идёт после финального свистка.
 *
 * Разгон перед матчем -- это длительность файла минус длина матча минус этот
 * хвост. Хвост приходится знать отдельно: из длительности видно только, что
 * файл длиннее матча, а где именно в нём ноль -- нет.
 *
 * Три секунды -- замерено по звуку присланного файла: отсчёт 3-2-1 на 1, 2,
 * 3, старт на 4, конец автономки на 34, телеоп на 42,8, эндгейм на 102,
 * последние двадцать секунд на 142, финальный свисток на 162 -- при разгоне в
 * четыре секунды это ровно наши фазы, а файл длится 165.
 *
 * Поставят видео, которое кончается на свистке -- здесь ноль.
 */
const FILM_TAIL = 3;

/**
 * Имена записей в `public/sounds` -- они же вырезки из дорожки видео.
 */
/**
 * Через сколько секунд после конца автономки идёт отсчёт перед драйверским.
 *
 * Замерено по дорожке видео: 39.0 минус 34.0.
 */
const COUNT_AT = 5;

/** Вся длина матча вместе с паузой между фазами. */
const MATCH = AUTO + TRANS + TELE;

/** Официальный таймер матча на ютубе -- запасной экран. */
const TIMER_ON_YOUTUBE = 'https://youtu.be/y-MWBWXZ1Uo';

const CLIPS = ['charge', 'buz3', 'count', 'bells', 'chime', 'whistle', 'endbuz'] as const;

type Phase = 'idle' | 'auto' | 'trans' | 'tele' | 'done';
type Side = 'red' | 'blue';

interface Labels {
  title: string;
  intro: string;
  start: string;
  pause: string;
  resume: string;
  reset: string;
  sound: string;
  youtube: string;
  phases: Record<Phase, string>;
  finalSeconds: string;
  red: string;
  blue: string;
  auto: string;
  teleop: string;
  penalty: string;
  penaltyNote: string;
  total: string;
  clear: string;
}

/** Строка счёта: что считаем, сколько стоит и сколько максимум. */
interface Line {
  id: string;
  label: string;
  points: number;
  max: number;
  phase: 'auto' | 'teleop';
}

/**
 * Строки счёта собираются из таблицы мануала, а не выписываются заново.
 *
 * Два робота в альянсе, поэтому у всего, что делает робот, потолок -- два.
 * У остального потолка нет, и предел взят с запасом, чтобы счётчик не упёрся
 * в середине матча.
 */
function lines(): Line[] {
  const out: Line[] = [];

  for (const row of SCORING) {
    const robot = row.group === 'Robot';
    const once = row.achievement === 'HIVE TIP';

    if (row.auto !== null) {
      out.push({
        id: `a-${row.achievement}`,
        label: row.achievement,
        points: row.auto,
        max: robot ? 2 : once ? 1 : 30,
        phase: 'auto',
      });
    }

    if (row.teleop !== null) {
      out.push({
        id: `t-${row.achievement}`,
        label: row.achievement,
        points: row.teleop,
        max: robot ? 2 : once ? 1 : 30,
        phase: 'teleop',
      });
    }
  }

  return out;
}

const LINES = lines();

export function MatchCalculator({ labels }: { labels: Labels }) {
  /**
   * Единственные часы матча -- секунды от его начала.
   *
   * Фаза и остаток считаются от них, а не хранятся отдельно: раньше фаза
   * была своим состоянием и менялась внутри обновляющей функции остатка, а
   * та вызывается на каждом кадре, пока новый запас времени не доедет до
   * состояния. За эти кадры матч успевал пролететь все фазы разом, и все
   * сигналы звучали в одну секунду.
   */
  const [elapsed, setElapsed] = useState(0);
  const [started, setStarted] = useState(false);
  const [running, setRunning] = useState(false);

  /** Метка времени, от которой считаются секунды, когда видео нет. */
  const base = useRef(0);
  const [sound, setSound] = useState(true);

  const [counts, setCounts] = useState<Record<string, number>>({});
  const [fouls, setFouls] = useState<Record<Side, number>>({ red: 0, blue: 0 });

  const audio = useRef<AudioContext | null>(null);
  const soundOn = useRef(true);
  soundOn.current = sound;

  /**
   * Видео официального таймера -- оно же циферблат.
   *
   * `lead` -- отсчёт перед стартом: длительность файла минус длина матча.
   * Пока он идёт, часы стоят, а на экране отсчёт из самого видео.
   *
   * `videoOk` гаснет, если файл не отдался: тогда остаются наши цифры и
   * наши сигналы, то есть ровно то, что было до видео.
   */
  const film = useRef<HTMLVideoElement | null>(null);
  const [lead, setLead] = useState(0);
  const [videoOk, setVideoOk] = useState(true);

  /** Пока звук идёт из видео, свои сигналы молчат -- иначе двоятся. */
  const filmDrives = useRef(false);
  filmDrives.current = videoOk;

  /**
   * Звук берётся из таймера FTC, который прислали как образец: те же частоты,
   * та же длительность, тот же порядок нот. Браузер не даёт завести звук до
   * первого касания страницы, поэтому контекст создаётся по нажатию, а не
   * при загрузке.
   */
  const ctx = useCallback(() => {
    if (typeof window === 'undefined') return null;
    try {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      if (!audio.current) audio.current = new Ctor();
      if (audio.current.state === 'suspended') void audio.current.resume();
      return audio.current;
    } catch {
      return null;
    }
  }, []);

  /**
   * Записи сигналов -- вырезки из дорожки того же видео.
   *
   * То есть с видео и без него звучит одно и то же: старт с четвёртой
   * секунды файла, зуммер автономки с тридцать четвёртой, отсчёт перед
   * драйверским с тридцать девятой и так далее.
   *
   * Элемент на дорожку, а не на проигрывание: сигналы не накладываются друг
   * на друга, а новый элемент на каждый сигнал заставлял бы браузер заново
   * идти за файлом.
   */
  const clips = useRef<Map<string, HTMLAudioElement>>(new Map());

  /**
   * Забрать записи заранее -- и тем самым узнать, что они есть.
   *
   * Брать файл в момент сигнала было нельзя: отказ приходит уже после
   * того, как мы ответили «сыграло», и запасной синтез в этот момент сыграть
   * нельзя. Именно так старт матча и оказывался беззвучным.
   */
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const made = new Map<string, HTMLAudioElement>();
    for (const name of CLIPS) {
      const element = new Audio(`/sounds/${name}.wav`);
      element.preload = 'auto';
      element.addEventListener('error', () => clips.current.delete(name));
      made.set(name, element);
      clips.current.set(name, element);
      element.load();
    }

    return () => {
      for (const [name, element] of made) {
        element.pause();
        if (clips.current.get(name) === element) clips.current.delete(name);
      }
    };
  }, []);

  /**
   * Проиграть запись. Вернула false -- значит записи нет, и сигнал должен
   * прозвучать синтезом.
   *
   * Браузер не даёт играть до первого касания страницы, но таймер иначе и
   * не запускается: первый сигнал идёт по нажатию «Старт».
   */
  const clip = useCallback((name: string): boolean => {
    // Звук матча идёт из видео; свой сигнал здесь был бы вторым эхом.
    if (filmDrives.current) return true;
    if (!soundOn.current || typeof window === 'undefined') return false;

    const element = clips.current.get(name);
    // Нет файла или он ещё не дошёл -- пусть сыграет синтез, чем тишина.
    if (!element || element.readyState < 2) return false;

    try {
      element.currentTime = 0;
      const played = element.play();
      if (played) void played.catch(() => clips.current.delete(name));
      return true;
    } catch {
      return false;
    }
  }, []);

  const note = useCallback(
    (type: OscillatorType, f: number, at: number, dur: number, vol: number, att = 0.02, rel = 0.06) => {
      if (!soundOn.current) return null;
      const c = ctx();
      if (!c) return null;

      const o = c.createOscillator();
      const g = c.createGain();
      o.type = type;
      o.frequency.value = f;
      o.connect(g);
      g.connect(c.destination);

      const st = c.currentTime + at;
      g.gain.setValueAtTime(0, st);
      g.gain.linearRampToValueAtTime(vol, st + att);
      g.gain.setValueAtTime(vol, st + Math.max(att, dur - rel));
      g.gain.linearRampToValueAtTime(0, st + dur);
      o.start(st);
      o.stop(st + dur + 0.02);
      return o;
    },
    [ctx],
  );

  const ping = useCallback(
    (f: number, at: number, dur: number, vol: number) => {
      if (!soundOn.current) return;
      const c = ctx();
      if (!c) return;

      const o = c.createOscillator();
      const g = c.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(g);
      g.connect(c.destination);

      const st = c.currentTime + at;
      g.gain.setValueAtTime(0.0001, st);
      g.gain.exponentialRampToValueAtTime(vol, st + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, st + dur);
      o.start(st);
      o.stop(st + dur + 0.02);
    },
    [ctx],
  );

  const bell = useCallback(
    (at: number) => {
      for (const [mult, gain] of [[1, 1], [2.76, 0.5], [5.4, 0.25], [8.93, 0.12]] as const) {
        ping(880 * mult, at, 1.4, 0.12 * gain);
      }
    },
    [ping],
  );

  /** Таблица 9-1: старт матча — «Cavalry Charge». */
  const cueStart = useCallback(() => {
    if (clip('charge')) return;
    for (const [f, at, dur] of [
      [392, 0, 0.15],
      [392, 0.17, 0.15],
      [523, 0.34, 0.15],
      [659, 0.51, 0.15],
      [784, 0.68, 0.6],
      [659, 1.3, 0.15],
      [784, 1.47, 0.8],
    ] as const) {
      note('sawtooth', f, at, dur, 0.09, 0.02, 0.05);
      note('square', f, at, dur, 0.04, 0.02, 0.05);
    }
  }, [note, clip]);

  /** Конец автономки — зуммер трижды. */
  const cueAutoEnd = useCallback(() => {
    if (clip('buz3')) return;
    for (const at of [0, 0.7, 1.4]) {
      note('sawtooth', 150, at, 0.45, 0.2, 0.01, 0.03);
      note('square', 151, at, 0.45, 0.08, 0.01, 0.03);
    }
  }, [note, clip]);

  /** Начало драйверского периода — три колокола. */
  const cueTele = useCallback(() => {
    if (clip('bells')) return;
    bell(0);
    bell(0.8);
    bell(1.6);
  }, [bell, clip]);

  /**
   * Отсчёт перед драйверским периодом -- три сигнала.
   *
   * В файле они на 39, 40 и 41 секунде, то есть через пять секунд после
   * зуммера конца автономки, а не через одну: раньше объявление шло на
   * четыре секунды раньше, чем в видео.
   */
  const cueCount = useCallback(() => {
    if (clip('count')) return;
    for (const at of [0, 1, 2]) ping(880, at, 0.3, 0.16);
  }, [ping, clip]);

  /** Владение FLOWER разблокировано — перезвон. */
  const cueFlower = useCallback(() => {
    if (clip('chime')) return;
    ping(1047, 0, 1.3, 0.16);
    ping(1568, 0.2, 1.6, 0.12);
  }, [ping, clip]);

  /** Последние двадцать секунд — паровозный свисток. */
  const cueFinal = useCallback(() => {
    if (clip('whistle')) return;
    const c = ctx();
    if (!c || !soundOn.current) return;

    for (const [f, vol] of [[523, 0.07], [659, 0.07], [784, 0.06]] as const) {
      const o = note('sine', f, 0, 1.4, vol, 0.08, 0.35);
      if (!o) continue;

      // Дрожание высоты: без него это ровная нота, а не свисток.
      const lfo = c.createOscillator();
      const depth = c.createGain();
      lfo.frequency.value = 6;
      depth.gain.value = 7;
      lfo.connect(depth);
      depth.connect(o.frequency);
      lfo.start(c.currentTime);
      lfo.stop(c.currentTime + 1.5);
    }
  }, [ctx, note, clip]);

  /** Конец матча — зуммер на три секунды. */
  const cueEnd = useCallback(() => {
    if (clip('endbuz')) return;
    note('sawtooth', 200, 0, 3, 0.16, 0.02, 0.15);
    note('square', 201, 0, 3, 0.06, 0.02, 0.15);
  }, [note, clip]);

  /** Матч остановлен судьёй — тифон. */
  const cueStop = useCallback(() => {
    note('sawtooth', 110, 0, 1.8, 0.14, 0.05, 0.4);
    note('sine', 55, 0, 1.8, 0.2, 0.05, 0.4);
  }, [note]);

  /**
   * Расписание сигналов -- секунды от начала матча, как в присланном файле.
   *
   * В самом видео матч начинается на четвёртой секунде, и дальше всё
   * совпадает: зуммер на 34.0 (+30), отсчёт на 39.0 (+35), колокола на
   * 42.0 (+38), эндгейм на 102.0 (+98), последние двадцать на 142.0 (+138),
   * финальный зуммер на 162.0 (+158).
   */
  const marks = useMemo<[number, () => void][]>(
    () => [
      [AUTO, cueAutoEnd],
      [AUTO + COUNT_AT, cueCount],
      [AUTO + TRANS, cueTele],
      [MATCH - FLOWER_AT, cueFlower],
      [MATCH - FINAL, cueFinal],
      [MATCH, cueEnd],
    ],
    [cueAutoEnd, cueCount, cueTele, cueFlower, cueFinal, cueEnd],
  );

  /** Какой сигнал следующий: так ни один не повторится и ни один не потеряется. */
  const nextMark = useRef(0);

  /**
   * Часы идут по системному времени, а при видео -- по самому видео.
   *
   * Счёт кадров врёт тем сильнее, чем больше их пропущено, а `setInterval` --
   * чем дольше открыта вкладка. На табло турнира расходиться нельзя.
   */
  useEffect(() => {
    if (!running) return;

    let raf = 0;
    const tick = () => {
      const movie = film.current;
      // Видео -- сам циферблат: если оно идёт, часы идут вместе с ним.
      const raw =
        videoOk && movie && Number.isFinite(movie.currentTime)
          ? movie.currentTime - lead
          : (performance.now() - base.current) / 1000;
      const now = Math.min(MATCH, Math.max(0, raw));

      while (nextMark.current < marks.length && marks[nextMark.current][0] <= now) {
        marks[nextMark.current][1]();
        nextMark.current += 1;
      }

      setElapsed(now);
      if (now >= MATCH) {
        setRunning(false);
        return;
      }

      raf = requestAnimationFrame(tick);
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [running, videoOk, lead, marks]);

  /**
   * Замерить разгон по самому файлу.
   *
   * Вызывается не только из `onLoadedMetadata`: если файл уже в кэше
   * браузера, `loadedmetadata` успевает произойти до того, как React
   * навесит обработчик, и событие теряется. Тогда разгон оставался нулевым,
   * часы начинали считать вместе с отсчётом 3-2-1 и уходили вперёд видео на
   * четыре секунды -- то есть ровно на то, что эта величина и описывает.
   */
  const measureLead = useCallback((movie: HTMLVideoElement | null) => {
    if (!movie || !Number.isFinite(movie.duration) || movie.duration <= 0) return;
    setLead(Math.max(0, movie.duration - (AUTO + TRANS + TELE) - FILM_TAIL));
  }, []);

  useEffect(() => {
    const movie = film.current;
    // readyState >= 1 -- метаданные уже есть, события ждать нечего.
    if (movie && movie.readyState >= 1) measureLead(movie);
  }, [measureLead, videoOk]);

  function start() {
    const movie = film.current;
    // Последняя возможность замерить разгон: к нажатию «Старт» метаданные
    // есть всегда, даже если событие потерялось на кэшированном файле.
    measureLead(movie);

    if (!started || elapsed >= MATCH) {
      nextMark.current = 0;
      setElapsed(0);
      setStarted(true);
      base.current = performance.now();
      // С начала файла: отсчёт перед матчем -- часть таймера, а не заставка.
      // Сломанный файл не даёт перемотать себя -- это не повод не стартовать.
      if (movie) {
        try {
          movie.currentTime = 0;
        } catch {
          setVideoOk(false);
        }
      }
      cueStart();
    } else {
      // Продолжили: сдвигаем метку так, чтобы часы пошли с того же места.
      base.current = performance.now() - elapsed * 1000;
    }

    if (movie) void movie.play().catch(() => setVideoOk(false));
    setRunning(true);
  }

  function pause() {
    film.current?.pause();
    setRunning(false);
    cueStop();
  }

  function reset() {
    const movie = film.current;
    if (movie) {
      movie.pause();
      movie.currentTime = 0;
    }
    setRunning(false);
    setStarted(false);
    setElapsed(0);
    nextMark.current = 0;
  }

  /**
   * Фаза и остаток -- не состояние, а вид на часы.
   */
  const phase: Phase = !started
    ? 'idle'
    : elapsed >= MATCH
      ? 'done'
      : elapsed < AUTO
        ? 'auto'
        : elapsed < AUTO + TRANS
          ? 'trans'
          : 'tele';

  const left =
    phase === 'auto'
      ? AUTO - elapsed
      : phase === 'trans'
        ? AUTO + TRANS - elapsed
        : phase === 'tele'
          ? MATCH - elapsed
          : 0;

  /** Сколько показывать: до конца матча, а не до конца фазы. */
  const shown =
    phase === 'idle'
      ? AUTO + TELE
      : phase === 'done'
        ? 0
        : phase === 'trans'
          ? TELE
          : AUTO + TELE - Math.min(elapsed, AUTO) - Math.max(0, elapsed - AUTO - TRANS);

  const clock = format(shown);

  const phaseLabel =
    phase === 'tele' && left <= FINAL ? labels.finalSeconds : labels.phases[phase];

  function bump(side: Side, line: Line, delta: number) {
    const key = `${side}-${line.id}`;
    setCounts((previous) => {
      const next = Math.max(0, Math.min(line.max, (previous[key] ?? 0) + delta));
      return { ...previous, [key]: next };
    });
  }

  function total(side: Side): number {
    const scored = LINES.reduce(
      (sum, line) => sum + (counts[`${side}-${line.id}`] ?? 0) * line.points,
      0,
    );
    // Штрафы соперника добавляются нам: так их и начисляет мануал.
    return scored + (fouls[side === 'red' ? 'blue' : 'red'] ?? 0);
  }

  return (
    <div className="space-y-4">
      <Panel title={labels.title} bodyClassName="space-y-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-hairline bg-panel2/50 px-4 py-6">
          <span className="label">{phaseLabel}</span>

          {videoOk ? (
            // Видео -- циферблат; наши цифры идут под ним мелко, чтобы
            // панели счёта и полоса внизу читались одним взглядом с ним.
            <>
              <video
                ref={film}
                src="/timer/match.mp4"
                preload="auto"
                playsInline
                className="w-full max-w-xl rounded-xl border border-hairline bg-void"
                onLoadedMetadata={(event) => {
                  const movie = event.currentTarget;
                  movie.muted = !soundOn.current;
                  // Разгон -- из самого файла: заменят видео, подхватится.
                  measureLead(movie);
                }}
                onError={() => setVideoOk(false)}
              />
              <span
                className={cx(
                  'nums text-[26px] font-extrabold leading-none tracking-tight',
                  phase === 'tele' && left <= FINAL ? 'text-crimsonText' : 'text-muted',
                )}
              >
                {clock}
              </span>
            </>
          ) : (
            <span
              className={cx(
                'nums text-[64px] font-extrabold leading-none tracking-tight sm:text-[88px]',
                phase === 'tele' && left <= FINAL ? 'text-crimsonText' : 'text-ink',
              )}
            >
              {clock}
            </span>
          )}

          <span className="h-1.5 w-full max-w-md overflow-hidden rounded-full bg-void">
            <span
              className="block h-full rounded-full bg-crimson transition-[width] duration-200"
              style={{ width: `${Math.min(100, (elapsed / (AUTO + TRANS + TELE)) * 100)}%` }}
            />
          </span>

          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={running ? pause : start}
              className="h-11 rounded-xl bg-crimsonDeep px-6 text-[14px] font-bold uppercase tracking-[0.1em] text-white transition hover:brightness-110"
            >
              {running ? labels.pause : phase === 'idle' || phase === 'done' ? labels.start : labels.resume}
            </button>

            <button
              type="button"
              onClick={reset}
              className="h-11 rounded-xl border border-hairline px-5 text-[14px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {labels.reset}
            </button>

            <button
              type="button"
              onClick={() =>
                setSound((value) => {
                  const next = !value;
                  if (film.current) film.current.muted = !next;
                  return next;
                })
              }
              aria-pressed={sound}
              className="h-11 rounded-xl border border-hairline px-5 text-[14px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {labels.sound}: {sound ? 'on' : 'off'}
            </button>

            {/* Тот же таймер на ютубе: его плеер разворачивается и звучит
                там, где встроенному видео браузер этого не даёт. */}
            <a
              href={TIMER_ON_YOUTUBE}
              target="_blank"
              rel="noreferrer noopener"
              className="flex h-11 items-center rounded-xl border border-hairline px-5 text-[14px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
            >
              {labels.youtube}
            </a>
          </div>
        </div>
      </Panel>

      <div className="grid gap-4 lg:grid-cols-2">
        {(['red', 'blue'] as const).map((side) => (
          <Panel
            key={side}
            title={side === 'red' ? labels.red : labels.blue}
            bodyClassName="space-y-3"
            action={<span className="nums text-[26px] font-extrabold text-ink">{total(side)}</span>}
          >
            {(['auto', 'teleop'] as const).map((group) => (
              <div key={group} className="space-y-1.5">
                <span className="label">{group === 'auto' ? labels.auto : labels.teleop}</span>

                {LINES.filter((line) => line.phase === group).map((line) => {
                  const value = counts[`${side}-${line.id}`] ?? 0;

                  return (
                    <div
                      key={line.id}
                      className="flex items-center gap-2 rounded-lg border border-hairline bg-panel2/40 px-2.5 py-1.5"
                    >
                      <span className="min-w-0 flex-1 text-[13px] text-muted">{line.label}</span>
                      <span className="nums shrink-0 text-[12px] text-dim">×{line.points}</span>

                      <span className="flex shrink-0 items-center gap-1">
                        <Step label="−" onClick={() => bump(side, line, -1)} />
                        <span className="nums w-7 text-center text-[15px] font-bold text-ink">{value}</span>
                        <Step label="+" onClick={() => bump(side, line, 1)} />
                      </span>
                    </div>
                  );
                })}
              </div>
            ))}

            <div className="space-y-1.5 border-t border-hairline pt-2.5">
              <span className="label">{labels.penalty}</span>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  value={fouls[side]}
                  onChange={(event) =>
                    setFouls((previous) => ({
                      ...previous,
                      [side]: Math.max(0, Number.parseInt(event.target.value || '0', 10)),
                    }))
                  }
                  aria-label={labels.penalty}
                  className="nums h-10 w-24 rounded-lg border border-hairline bg-panel px-2.5 text-[14px] text-ink outline-none focus:border-crimson/50"
                />
                <span className="text-[12px] leading-snug text-dim">{labels.penaltyNote}</span>
              </div>
            </div>
          </Panel>
        ))}
      </div>

      <button
        type="button"
        onClick={() => {
          setCounts({});
          setFouls({ red: 0, blue: 0 });
        }}
        className="h-10 w-full rounded-xl border border-hairline text-[13px] font-semibold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
      >
        {labels.clear}
      </button>
    </div>
  );
}

function Step({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="grid h-9 w-9 place-items-center rounded-lg border border-hairline bg-panel text-[16px] font-bold text-muted transition hover:border-crimson/50 hover:text-crimsonText"
    >
      {label}
    </button>
  );
}

function format(seconds: number): string {
  const whole = Math.max(0, Math.ceil(seconds - 1e-6));
  const minutes = Math.floor(whole / 60);
  const rest = whole % 60;
  return `${minutes}:${rest < 10 ? '0' : ''}${rest}`;
}
