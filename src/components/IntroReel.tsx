'use client';

import { useEffect, useRef, useState } from 'react';
import { ENDING_MS, SCENE_MS, type IntroScene } from '@/lib/intro';
import { Mark } from './shell/Mark';

/**
 * Вступительный ролик: страница, которую снимают экраном.
 *
 * Собрать видеофайл нечем, поэтому ролик живёт страницей. Кадр вертикальный,
 * 9:16, сцены сменяются сами -- включил запись экрана, подождал минуту,
 * получил ролик без монтажа. Заодно это вступление для тех, кто зашёл на
 * сайт впервые.
 *
 * Внутри рамки -- настоящий сайт в `iframe`, а не скриншоты. Скриншоты
 * пришлось бы переснимать после каждой правки, и ролик врал бы на второй
 * неделе; живая страница всегда показывает то, что есть сегодня.
 *
 * Экран внутри рамки медленно едет вниз всю сцену. Неподвижный он читается
 * как картинка; в роликах, по которым это сделано, кадр не стоит ни секунды,
 * и именно движение отличает запись экрана от набора скриншотов.
 *
 * Рамки появляются по мере надобности и больше не выгружаются: десяток
 * страниц разом -- это десяток загрузок на старте и рваная первая минута, а
 * выгружать показанное значит перезагружать его при повторе.
 */
/** Кадр строится в этих величинах и целиком масштабируется под экран. */
const STAGE_W = 1080;
const STAGE_H = 1920;

export function IntroReel({
  scenes,
  home,
  hold = 0,
  controls = true,
}: {
  scenes: IntroScene[];
  home: string;
  /** Сколько миллисекунд держать чёрный кадр перед началом -- для записи. */
  hold?: number;
  /** Показывать ли кнопки: при записи окна целиком они попадают в кадр. */
  controls?: boolean;
}) {
  const [index, setIndex] = useState(0);

  /** Пока идёт пауза, кадр чёрный: по ней в записи находят начало ролика. */
  const [waiting, setWaiting] = useState(hold > 0);

  useEffect(() => {
    if (hold <= 0) return;
    const timer = window.setTimeout(() => setWaiting(false), hold);
    return () => window.clearTimeout(timer);
  }, [hold]);

  /**
   * Масштаб кадра считается на клиенте, а не в CSS.
   *
   * `scale()` принимает число, а `calc(100vw / 1080)` -- длину, и правило
   * молча отбрасывалось: кадр рисовался в натуральную величину, и от него
   * был виден один угол.
   */
  const [scale, setScale] = useState(0.4);

  useEffect(() => {
    const fit = () =>
      setScale(Math.min(window.innerWidth / STAGE_W, window.innerHeight / STAGE_H));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const [mounted, setMounted] = useState<number[]>([0]);
  const [playing, setPlaying] = useState(true);

  /**
   * Номер прохода.
   *
   * Концовка анимирована средствами CSS, а они проигрываются один раз при
   * появлении элемента. Чтобы на втором круге лупа снова искала, блок
   * пересобирается: номер прохода стоит ключом.
   */
  const [pass, setPass] = useState(0);

  /** Последний кадр -- адрес сайта; он держится дольше, его читают. */
  const total = scenes.length + 1;
  const ending = index === scenes.length;

  useEffect(() => {
    if (!playing || waiting) return;
    // Концовка держится дольше сцены, поэтому шаг -- таймер, а не интервал.
    const timer = window.setTimeout(
      () =>
        setIndex((value) => {
          const next = (value + 1) % total;
          if (next === 0) setPass((count) => count + 1);
          return next;
        }),
      ending ? ENDING_MS : SCENE_MS,
    );
    return () => window.clearTimeout(timer);
  }, [playing, total, index, ending, waiting]);

  useEffect(() => {
    setMounted((list) => {
      // Соседняя сцена готовится заранее, чтобы переход не показывал пустоту.
      const next = [index, (index + 1) % total];
      const merged = [...new Set([...list, ...next])];
      return merged.length === list.length ? list : merged;
    });
  }, [index, total]);

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-black">
      {/* Сцена построена в 1080x1920 и целиком масштабируется под экран:
          так все размеры внутри заданы раз и навсегда, а кадр остаётся 9:16
          на любом мониторе. */}
      <div
        className="relative overflow-hidden bg-[#08090b]"
        style={{
          width: STAGE_W,
          height: STAGE_H,
          transform: `scale(${scale})`,
          transformOrigin: 'center',
          position: 'fixed',
          left: `calc(50vw - ${STAGE_W / 2}px)`,
          top: `calc(50vh - ${STAGE_H / 2}px)`,
        }}
      >
        {/* Свечение не стоит на месте: от сцены к сцене оно переезжает по
            кадру и дышит. Неподвижное пятно за десять сцен становится частью
            рамки, и кадр выглядит нарисованным один раз. */}
        <div
          aria-hidden
          className="intro-glow"
          style={{
            position: 'absolute',
            left: index % 2 === 0 ? -260 : 420,
            bottom: index % 3 === 0 ? -340 : -120,
            width: 900,
            height: 900,
            borderRadius: 900,
            background: '#e4404c',
            opacity: 0.1,
            transition: 'left 2200ms cubic-bezier(0.4, 0, 0.2, 1), bottom 2200ms cubic-bezier(0.4, 0, 0.2, 1)',
          }}
        />

        {/* Виньетка: края кадра гасятся, и взгляд держится в середине. */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            inset: 0,
            pointerEvents: 'none',
            background:
              'radial-gradient(120% 70% at 50% 42%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.55) 100%)',
          }}
        />

        {/* Знак в углу всю дорогу: по нему ролик узнают с любого кадра, даже
            если его смотрят без звука и с середины. */}
        <div
          aria-hidden
          className="absolute left-[64px] top-[58px] flex items-center gap-[18px]"
          style={{ opacity: ending ? 0 : 0.92, transition: 'opacity 400ms ease' }}
        >
          <span className="text-crimsonText">
            <Mark size={54} />
          </span>
          <span className="text-[30px] font-extrabold tracking-[0.1em] text-white/80">
            FTC <span className="text-crimsonText">ANALYTICS</span>
          </span>
        </div>

        {scenes.map((scene, position) => (
          <Scene
            key={scene.text}
            scene={scene}
            active={position === index}
            frame={mounted.includes(position)}
          />
        ))}

        {/* Последний кадр: лупа ищет по кадру и останавливается на названии. */}
        <div
          key={`ending-${pass}`}
          className="absolute inset-0 flex items-center justify-center"
          style={{
            opacity: ending ? 1 : 0,
            transition: 'opacity 500ms ease',
          }}
        >
          {ending && (
            <>
              <div className="intro-hunt absolute">
                <Mark size={260} />
              </div>

              <div className="intro-found flex flex-col items-center gap-6 pt-[220px]">
                <div className="flex text-[86px] font-extrabold tracking-[0.04em]">
                  <span className="text-white">FTC&nbsp;</span>
                  <span className="text-crimsonText">ANALYTICS</span>
                </div>
                <span className="text-[40px] font-bold text-crimsonText">{home}</span>
              </div>
            </>
          )}
        </div>

        {/* Отрезки времени сверху -- по одному на сцену, как в сторис: видно
            и сколько осталось до конца, и сколько всего частей. Одна тонкая
            полоса внизу этого не показывала. */}
        <div className="absolute inset-x-[64px] top-[132px] flex gap-[6px]">
          {Array.from({ length: total }).map((_, position) => (
            <span
              key={position}
              className="h-[5px] flex-1 overflow-hidden rounded-full bg-white/15"
            >
              <span
                className="block h-full rounded-full bg-crimson"
                style={{
                  width: position < index ? '100%' : position === index ? '100%' : '0%',
                  opacity: position === index ? 1 : position < index ? 0.55 : 0,
                  transition:
                    position === index
                      ? `width ${ending ? ENDING_MS : SCENE_MS}ms linear`
                      : 'opacity 300ms ease',
                }}
              />
            </span>
          ))}
        </div>
      </div>

      {/* Чёрная пауза перед началом -- метка для записи. */}
      {waiting && (
        <div
          aria-hidden
          className="fixed inset-0 z-[60] bg-black"
          style={{ transition: 'opacity 300ms ease' }}
        />
      )}

      {/* Управление -- вне кадра, в запись не попадает. */}
      <div
        className="fixed bottom-4 right-4 z-10 flex gap-2 text-[13px]"
        style={{ display: controls ? undefined : 'none' }}
      >
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          className="rounded-lg border border-white/20 bg-black/70 px-3 py-1.5 font-bold text-white/80"
        >
          {playing ? 'Pause' : 'Play'}
        </button>
        <button
          type="button"
          onClick={() => setIndex((value) => (value + 1) % total)}
          className="rounded-lg border border-white/20 bg-black/70 px-3 py-1.5 font-bold text-white/80"
        >
          Next
        </button>
      </div>
    </div>
  );
}

function Scene({ scene, active, frame }: { scene: IntroScene; active: boolean; frame: boolean }) {
  const loaded = useRef(false);
  if (frame) loaded.current = true;

  const box = useRef<HTMLIFrameElement | null>(null);

  /**
   * Пока сцена идёт, страница внутри рамки едет вниз.
   *
   * Рамка своего происхождения, поэтому прокрутить её содержимое можно
   * напрямую. Движение начинается не сразу: первые полсекунды кадр стоит,
   * чтобы успеть увидеть шапку, с которой страница начинается.
   */
  useEffect(() => {
    const frameEl = box.current;
    if (!active || !frameEl || !scene.scroll) return;

    let raf = 0;
    const started = performance.now();
    const hold = 600;
    const span = SCENE_MS - hold - 200;

    const step = () => {
      const moved = performance.now() - started - hold;
      const part = Math.min(1, Math.max(0, moved / span));
      try {
        frameEl.contentWindow?.scrollTo(0, (scene.scroll ?? 0) * part);
      } catch {
        // Чужое происхождение -- тогда просто без движения.
      }
      if (part < 1) raf = requestAnimationFrame(step);
    };

    raf = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(raf);
      try {
        frameEl.contentWindow?.scrollTo(0, 0);
      } catch {
        // см. выше
      }
    };
  }, [active, scene.scroll]);

  const [before, accent, after] = split(scene.text, scene.accent);

  return (
    <div
      className="absolute inset-0 flex flex-col items-center"
      style={{
        opacity: active ? 1 : 0,
        // Склейка: уходящая сцена отъезжает вглубь и размывается, приходящая
        // наезжает. Простое затухание читалось как смена слайдов.
        transform: active ? 'translateY(0) scale(1)' : 'translateY(40px) scale(0.965)',
        filter: active ? 'blur(0px)' : 'blur(10px)',
        transition: [
          'opacity 700ms cubic-bezier(0.4, 0, 0.2, 1)',
          'transform 900ms cubic-bezier(0.22, 1, 0.36, 1)',
          'filter 600ms ease',
        ].join(', '),
        pointerEvents: 'none',
      }}
    >
      {/* Подпись приходит словами: так её читают, а не узнают пятном. */}
      <p
        className="px-[90px] pt-[210px] text-center text-[62px] font-bold leading-[1.15]"
        style={{ color: '#f3f4f6' }}
      >
        {words(before).map((word, position) => (
          <Word key={`b-${position}`} active={active} delay={120 + position * 70}>
            {word}
          </Word>
        ))}
        {words(accent).map((word, position) => (
          <Word
            key={`a-${position}`}
            active={active}
            delay={340 + (words(before).length + position) * 70}
            accent
          >
            {word}
          </Word>
        ))}
        {words(after).map((word, position) => (
          <Word
            key={`c-${position}`}
            active={active}
            delay={340 + (words(before).length + words(accent).length + position) * 70}
          >
            {word}
          </Word>
        ))}
      </p>

      {/* Кадр без экрана -- не пустой экран.
          Знак переехал в угол, и такие сцены остались подписью на чёрном:
          четыре секунды пустоты посреди ролика. Теперь на них стоит большой
          знак, как и было задумано, -- он и разбивает ролик на части. */}
      {scene.path === '' && scene.kind !== 'compare' && (
        <div
          className="mt-[160px] flex flex-col items-center gap-[48px]"
          style={{
            transform: active ? 'scale(1)' : 'scale(0.9)',
            transition: 'transform 800ms cubic-bezier(0.22, 1, 0.36, 1)',
          }}
        >
          <span className="text-crimsonText">
            <Mark size={300} />
          </span>
          <span className="text-[44px] font-extrabold tracking-[0.12em] text-white/70">
            FTC <span className="text-crimsonText">ANALYTICS</span>
          </span>
        </div>
      )}

      {scene.kind === 'compare' && <Compare active={active} note={scene.note} />}

      {scene.path !== '' && (
        <div
          className={[
            'mt-[56px] overflow-hidden rounded-[44px] border-[3px] border-white/15',
            // Наезд идёт только на активной сцене, и смена класса запускает
            // его заново: иначе на втором круге кадр стоял бы уже наехавшим.
            active ? 'intro-frame' : '',
          ].join(' ')}
          style={{
            width: 700,
            height: 1290,
            opacity: active ? 1 : 0.4,
            transition: 'opacity 600ms ease',
            boxShadow: '0 40px 120px rgba(0,0,0,0.6)',
          }}
        >
          {loaded.current && (
            <iframe
              ref={box}
              src={scene.path}
              title={scene.text}
              scrolling="no"
              // Телефонная ширина, увеличенная до рамки: сайт рисует свою
              // мобильную вёрстку, а не уменьшенную настольную.
              style={{
                width: 390,
                height: 719,
                border: 'none',
                transform: 'scale(1.794)',
                transformOrigin: 'top left',
              }}
            />
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Три сайта рядом: два чужих и наш.
 *
 * Про FTC считают ещё два сайта, и зритель их знает -- делать вид, что мы
 * одни, глупо. Чужие названия написаны шрифтом, а не их знаками: кадр
 * показывает, с кем мы себя сравниваем, и не выдаёт себя за них. Сказано
 * только то, что проверяемо: что есть у нас, без единого слова о том, чего
 * нет у них.
 */
function Compare({ active, note }: { active: boolean; note?: string }) {
  const rows = [
    { name: 'FTC Events', tint: '#1f4e4a', ink: '#e8f3f1', mine: false },
    { name: 'FIRST Inspires', tint: '#121212', ink: '#f2f2f2', mine: false },
    { name: 'FTC Analytics', tint: '#1a0d10', ink: '#ffffff', mine: true },
  ];

  return (
    <div className="mt-[150px] flex w-full flex-col items-center gap-[34px]">
      {rows.map((row, position) => (
        <div
          key={row.name}
          className="flex items-center justify-center gap-[26px] rounded-[28px] px-[56px]"
          style={{
            width: 760,
            height: 148,
            background: row.tint,
            border: row.mine ? '3px solid #e4404c' : '3px solid rgba(255,255,255,0.08)',
            boxShadow: row.mine ? '0 0 80px rgba(228,64,76,0.35)' : 'none',
            // Строки въезжают по очереди, наша последней и крупнее.
            opacity: active ? 1 : 0,
            transform: active ? 'translateY(0) scale(1)' : 'translateY(30px) scale(0.96)',
            transition: `opacity 500ms ease ${position * 420}ms, transform 600ms cubic-bezier(0.22, 1, 0.36, 1) ${position * 420}ms`,
          }}
        >
          {row.mine && (
            <span className="text-crimsonText">
              <Mark size={74} />
            </span>
          )}
          <span
            className="text-[54px] font-extrabold tracking-[0.02em]"
            style={{ color: row.ink }}
          >
            {row.mine ? (
              <>
                FTC <span className="text-crimsonText">ANALYTICS</span>
              </>
            ) : (
              row.name
            )}
          </span>
        </div>
      ))}

      <p
        className="mt-[16px] px-[110px] text-center text-[38px] leading-[1.3] text-white/55"
        style={{
          opacity: active ? 1 : 0,
          transition: 'opacity 500ms ease 1500ms',
        }}
      >
{note}
      </p>
    </div>
  );
}

/** Слова фразы вместе с пробелом после каждого. */
function words(text: string): string[] {
  return text.split(/(\s+)/).filter((part) => part !== '');
}

/**
 * Одно слово подписи: приходит снизу, с небольшим опозданием от соседнего.
 *
 * Фраза целиком появлялась одним куском -- глаз видел пятно и только потом
 * начинал читать. По словам она читается сразу, и акцент успевает загореться
 * последним.
 */
function Word({
  children,
  active,
  delay,
  accent = false,
}: {
  children: string;
  active: boolean;
  delay: number;
  accent?: boolean;
}) {
  if (/^\s+$/.test(children)) return <span>{children}</span>;

  return (
    <span
      className={accent ? 'text-crimsonText' : undefined}
      style={{
        display: 'inline-block',
        opacity: active ? 1 : 0,
        transform: active ? 'translateY(0)' : 'translateY(22px)',
        transition: active
          ? `opacity 420ms ease ${delay}ms, transform 520ms cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`
          : 'opacity 200ms ease, transform 200ms ease',
      }}
    >
      {children}
    </span>
  );
}

/** Разрезать фразу на «до», «акцент» и «после». */
function split(text: string, accent: string): [string, string, string] {
  const at = text.indexOf(accent);
  if (at < 0) return [text, '', ''];
  return [text.slice(0, at), accent, text.slice(at + accent.length)];
}
