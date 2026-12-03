import { siteHost } from './site';

/**
 * Общая обвязка картинок для соцсетей.
 *
 * Все посты сделаны на одну колодку: шапка со знаком и рубрикой слева,
 * календарь с неделей справа, тело из белых «таблеток» и жирная подпись внизу
 * с адресом сайта. Смысл в том, что ленту листают, а не читают: пост узнают по
 * рамке за долю секунды до того, как прочитают заголовок, и рамка обязана быть
 * одна и та же у итогов турнира, у рейтинга недели и у топа матчей.
 *
 * Фон кремовый с градиентом, строки -- белые карточки с тенью. Это не вкус, а
 * повторение формата, который в этой нише уже вылежан: в ленте Instagram
 * подряд идут чужие фотографии, и светлый пост на их фоне держит внимание,
 * тогда как тёмный читается как провал. Белая карточка поверх кремового даёт
 * каждой строке границу без единой линии -- таблица из двадцати строк остаётся
 * читаемой с ладони.
 *
 * Satori не знает переменных CSS и наследования шрифта, поэтому цвета здесь
 * числами, а `fontFamily` проставляется на каждом узле, где он важен.
 */

export const POST_W = 1080;
export const POST_H = 1350;

/** Палитра постов. */
export const C = {
  /** Небо: тёмный верх и чуть более тёплый низ, как на сайте. */
  paper: '#08090c',
  paperBottom: '#150f12',
  /** Текст поверх неба -- всё, что лежит не в карточке. */
  onDark: '#f4f5f7',
  onDarkMuted: '#8c93a1',
  /** Плашка строки. Тёмная, а не белая: см. шапку файла. */
  card: '#14161b',
  /** Выделенная плашка -- лидер, своя команда. */
  cardHi: '#1b1f27',
  /** Приглушённая плашка -- блоки второго плана, заглушка аватара. */
  tint: '#1a1d25',
  line: '#212530',
  lineStrong: '#2b3040',
  /** Обводка геройской плашки: красный, уведённый в фон. */
  heroEdge: '#4a1d22',
  ink: '#f4f5f7',
  muted: '#8c93a1',
  faint: '#5d636f',
  red: '#e02430',
  /** Заливка дорожки-шкалы под числом. Было #7a151c -- слишком близко к
   *  цвету самой карточки (#14161b), полоска у низких строк терялась. */
  redBar: '#9c1d26',
  redSoft: '#2a1114',
  gold: '#f0b429',
  goldSoft: '#2a2112',
  green: '#22c55e',
  /** Текст на залитой тёмной плашке. */
  onFill: '#ffffff',
} as const;

/** Знак сайта -- тот же, что в шапке сайта: лупа с прицелом. */
export function Mark({ size, color = C.red }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <circle cx="42" cy="40" r="28" fill="none" stroke={color} strokeWidth="9" />
      <path d="M 62 60 L 86 84" stroke={color} strokeWidth="13" strokeLinecap="round" />
      <path d="M 42 5 L 42 19" stroke={color} strokeWidth="7" strokeLinecap="round" />
      <path d="M 42 61 L 42 75" stroke={color} strokeWidth="7" strokeLinecap="round" />
      <path d="M 7 40 L 21 40" stroke={color} strokeWidth="7" strokeLinecap="round" />
      <path d="M 63 40 L 77 40" stroke={color} strokeWidth="7" strokeLinecap="round" />
    </svg>
  );
}

/** Листок календаря -- значок при неделе, нарисованный, а не эмодзи. */
function CalendarGlyph({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <rect x="4" y="9" width="40" height="35" rx="5" fill={C.onDark} />
      <rect x="4" y="9" width="40" height="9" rx="5" fill={C.onDark} />
      <rect x="11" y="3" width="6" height="11" rx="3" fill={C.onDark} />
      <rect x="31" y="3" width="6" height="11" rx="3" fill={C.onDark} />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={9 + col * 8.2}
            y={23 + row * 6.6}
            width={5}
            height={4}
            rx={1}
            fill={C.paper}
          />
        )),
      )}
    </svg>
  );
}

/**
 * Звёздное небо под постом.
 *
 * На сайте оно собрано из повторяющихся радиальных градиентов -- приём,
 * который Satori не понимает: он знает линейный градиент и не разворачивает
 * многослойную плитку. Поэтому здесь звёзды нарисованы явными окружностями.
 *
 * Координаты берёт простой детерминированный генератор, а не Math.random:
 * один и тот же пост обязан выходить одинаковым при каждом рендере. Иначе
 * перевыпуск той же карточки давал бы другое небо, и два скриншота одного
 * поста выглядели бы как два разных поста.
 *
 * Звёзды мелкие и разной яркости. Поле одинаковых точек читается как шум, а
 * не как небо; разброс размеров -- это всё, что отличает одно от другого.
 */
function Starfield() {
  // Линейный конгруэнтный генератор: четыре строки вместо зависимости.
  let seed = 20261124;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const stars = Array.from({ length: 190 }, () => {
    const r = next();
    return {
      x: Math.round(next() * POST_W),
      y: Math.round(next() * POST_H),
      // Яркие редки: небо держится на том, что их мало.
      radius: r > 0.94 ? 1.9 : r > 0.78 ? 1.4 : 1,
      opacity: r > 0.94 ? 0.9 : r > 0.78 ? 0.6 : 0.34,
    };
  });

  return (
    <svg
      width={POST_W}
      height={POST_H}
      style={{ position: 'absolute', top: 0, left: 0 }}
    >
      {/* Свет из верхних углов -- та же подсветка, что на страницах сайта. */}
      <defs>
        <radialGradient id="glowLeft" cx="0%" cy="0%" r="70%">
          <stop offset="0%" stopColor="rgba(214,31,44,0.22)" />
          <stop offset="100%" stopColor="rgba(214,31,44,0)" />
        </radialGradient>
        <radialGradient id="glowRight" cx="100%" cy="0%" r="70%">
          <stop offset="0%" stopColor="rgba(214,31,44,0.14)" />
          <stop offset="100%" stopColor="rgba(214,31,44,0)" />
        </radialGradient>
      </defs>
      <rect x="0" y="0" width={POST_W} height={POST_H} fill="url(#glowLeft)" />
      <rect x="0" y="0" width={POST_W} height={POST_H} fill="url(#glowRight)" />
      {stars.map((star, index) => (
        <circle
          key={index}
          cx={star.x}
          cy={star.y}
          r={star.radius}
          fill="#ffffff"
          opacity={star.opacity}
        />
      ))}
    </svg>
  );
}

/**
 * Шапка поста: знак и рубрика слева, неделя справа.
 *
 * Знак и рубрика стоят в два этажа, а не в строку: рубрика («Топ матчей»,
 * «Рейтинг») -- это название выпуска, и в одной строке со знаком она читалась
 * бы как часть названия сайта.
 */
export function PostHeader({
  title,
  accent,
  week,
  date,
  flag,
}: {
  /** Рубрика выпуска: «Weekly leaderboard», «Season map». Ставится капителью. */
  title: string;
  /** Оставлено для старых вызовов: приклеивается к рубрике через пробел. */
  accent?: string;
  week?: string;
  date?: string;
  /** Флаг страны выпуска, `/flags/kz-80.png`. По нему превью узнают в ленте. */
  flag?: string;
}) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 11 }}>
          <Mark size={42} />
          <span style={{ display: 'flex', fontSize: 40, fontFamily: 'Archivo' }}>
            <span style={{ color: C.onDark }}>FTC</span>
            <span style={{ color: C.red }}>Analytics</span>
          </span>
        </div>
        <span
          style={{
            display: 'flex',
            fontSize: 25,
            fontFamily: 'Archivo',
            letterSpacing: 3.4,
            textTransform: 'uppercase',
            color: C.onDarkMuted,
            marginTop: 5,
          }}
        >
          {accent ? `${title} ${accent}` : title}
        </span>
      </div>

      {(week || flag) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          {week && (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
              <span style={{ fontSize: 32, fontFamily: 'Archivo', color: C.onDark, lineHeight: 1.1 }}>
                {week}
              </span>
              {date && (
                <span style={{ fontSize: 21, fontFamily: 'Archivo', color: C.onDarkMuted, lineHeight: 1.2 }}>
                  {date}
                </span>
              )}
            </div>
          )}
          {flag && <img src={flag} width={66} height={44} style={{ borderRadius: 5 }} />}
        </div>
      )}
    </div>
  );
}

/**
 * Подпись внизу: куда идти за остальным.
 *
 * Жирно и крупно, с чертой под строкой -- это подпись выпуска, а не сноска.
 * Пост расходится скриншотами, и адрес обязан пережить пересъём с чужого
 * экрана.
 */
export function PostFooter({ label, note }: { label?: string; note?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        marginTop: 'auto',
        paddingTop: 18,
        width: '100%',
      }}
    >
      {/* Дата среза снимает половину вопросов в комментариях и стоит строку. */}
      {note && (
        <span
          style={{
            display: 'flex',
            alignSelf: 'flex-start',
            fontSize: 18,
            fontFamily: 'Archivo',
            color: C.faint,
            marginBottom: 15,
          }}
        >
          {note}
        </span>
      )}
      <div style={{ display: 'flex', width: '100%', height: 3, background: C.line }} />
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, fontFamily: 'Archivo', marginTop: 17 }}>
        <span style={{ fontSize: 38, color: C.onDark }}>{label ?? 'every FTC team and event at'}</span>
        <span
          style={{
            display: 'flex',
            fontSize: 38,
            color: C.onDark,
            borderBottom: `4px solid ${C.red}`,
            paddingBottom: 3,
          }}
        >
          {siteHost()}
        </span>
      </div>
    </div>
  );
}

/**
 * Белая карточка строки.
 *
 * Тень, а не рамка: двадцать рамок подряд на кремовом сливаются в сетку, а
 * тень оставляет строки отдельными предметами, лежащими на бумаге.
 */
export function Pill({
  children,
  tone = 'plain',
}: {
  children: React.ReactNode;
  tone?: 'plain' | 'gold' | 'hero';
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        width: '100%',
        gap: 14,
        padding: '8px 14px 8px 8px',
        borderRadius: 14,
        background: tone === 'gold' ? C.goldSoft : tone === 'hero' ? C.cardHi : C.card,
        border: `2px solid ${
          tone === 'gold' ? '#5a4512' : tone === 'hero' ? C.heroEdge : C.line
        }`,
      }}
    >
      {children}
    </div>
  );
}

/** Надпись-рубрика внутри блока. */
export function Eyebrow({ children, color = C.red }: { children: string; color?: string }) {
  return (
    <span
      style={{
        display: 'flex',
        fontSize: 21,
        fontFamily: 'Archivo',
        letterSpacing: 1.5,
        textTransform: 'uppercase',
        color,
      }}
    >
      {children}
    </span>
  );
}

/**
 * Имя команды без экзотики.
 *
 * Команды любят каомодзи и редкие значки, а в шрифте поста их нет -- и вместо
 * «xCylia ᕙ(•‿•)ᕗ» получается ряд пустых прямоугольников, который выглядит как
 * поломка. Оставляем латиницу, кириллицу, цифры и обычную пунктуацию.
 */
export function cleanName(name: string | null | undefined, limit = 24): string {
  return (name ?? '')
    .replace(/[^ -~Ѐ-ӿ]/g, '')
    // Скобки, из которых вынули каомодзи, остаются пустыми: «Panheya ( )».
    .replace(/[([{]\s*[)\]}]/g, '')
    .replace(/\s+/g, ' ')
    .replace(/[\s·,-]+$/, '')
    .trim()
    .slice(0, limit);
}

/** Плашка с местом: чёрный квадрат с белой цифрой, как на бланке. */
export function Place({ n, size = 48 }: { n: number; size?: number }) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: size,
        height: size,
        borderRadius: Math.round(size * 0.27),
        background: '#0e1014',
        border: `2px solid ${C.line}`,
        color: C.ink,
        fontSize: Math.round(size * 0.52),
        fontFamily: 'Archivo',
      }}
    >
      {n}
    </div>
  );
}

/**
 * Аватарка команды, а где её нет -- плитка с кодом.
 *
 * Логотипа нет -- в кадре пусто. Плитка с тремя буквами, вынутыми из номера,
 * была выдуманной картинкой: команда такого знака не делала, а пост выдавал
 * его за её знак. Место за аватаркой остаётся, чтобы строки не разъезжались.
 *
 * Круг, а не квадрат: так набран бланк, и круг отличает логотип команды от
 * плашки с местом рядом -- два квадрата подряд сливаются в один блок.
 */
export function Avatar({
  src,
  size = 44,
}: {
  src: string | null | undefined;
  /** Остаётся для совместимости с вызовами; в кадр не попадает. */
  tag?: string;
  size?: number;
}) {
  if (src) {
    return (
      <img
        src={src}
        width={size}
        height={size}
        style={{
          width: size,
          height: size,
          borderRadius: size,
          objectFit: 'cover',
          border: `2px solid ${C.line}`,
        }}
      />
    );
  }

  // Логотипа нет -- значит в кадре ничего. Плитка с тремя буквами из номера
  // команды -- выдуманная картинка, а пост не имеет права показывать то, чего
  // у команды нет. Место остаётся за ней, чтобы строки не разъезжались.
  return <div style={{ display: 'flex', width: size, height: size }} />;
}

/**
 * Стрелка «результат этой недели».
 *
 * Зелёная и единственная цветная деталь кроме красного -- именно потому, что
 * означает ровно одно: строка появилась или поднялась за последние семь дней.
 * Остальные строки стоят здесь с прошлых недель, и без этой пометки свежий
 * рейтинг неотличим от позапрошлого.
 *
 * Выводится из даты турнира, а не из памяти о прошлом рейтинге: результат,
 * поставленный на этой неделе, -- это факт, который виден прямо в данных.
 * «Поднялась на три места» потребовало бы хранить прошлый рейтинг, и пока
 * фоновая задача не накопила слепков, такую стрелку пришлось бы выдумывать.
 */
export function FreshArrow({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24">
      <path d="M12 3 L21 13 H16 V21 H8 V13 H3 Z" fill={C.green} />
    </svg>
  );
}

/** Был ли результат поставлен за последние `days` дней. */
export function isFresh(iso: string | null | undefined, days = 7, now = new Date()): boolean {
  if (!iso) return false;
  const when = new Date(`${iso}T00:00:00Z`).getTime();
  if (Number.isNaN(when)) return false;
  return now.getTime() - when <= days * 24 * 60 * 60 * 1000;
}

/**
 * Счёт на полосе: красная плашка слева, число справа.
 *
 * Полоса длиной по величине -- то же, что в таблицах на сайте: разрыв между
 * первым и десятым виден раньше, чем прочитаны цифры.
 */
export function Score({
  value,
  unit,
  share,
  width = 250,
  /**
   * Сколько места отведено под само число.
   *
   * Отдельным параметром, потому что оно не одинаковое: «288» в Archivo Black
   * занимает около восьмидесяти пикселей, а «183.6» -- сто двадцать пять, и
   * колонки на одну ширину хватало только первому. Второе вылезало влево и
   * ложилось поверх полосы -- ровно то, что на картинке и было видно.
   */
  numberWidth = 150,
  /** Меньший размер числа и полосы -- для длинных списков строк, не для героя. */
  compact = false,
}: {
  value: string;
  unit: string;
  /** Доля от лучшего значения, 0-1. */
  share: number;
  width?: number;
  numberWidth?: number;
  compact?: boolean;
}) {
  const GAP = 12;
  // Полоса занимает то, что осталось: её максимум считается от ширины блока
  // за вычетом числа, а не задан числом, иначе сумма снова превысит блок.
  const barMax = Math.max(0, width - numberWidth - GAP);
  const bar = Math.round(barMax * Math.max(0.12, Math.min(1, share)));

  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', width }}>
      <div
        style={{
          display: 'flex',
          height: compact ? 26 : 36,
          width: bar,
          borderRadius: 7,
          background: C.redBar,
          marginRight: GAP,
        }}
      />
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'flex-end',
          width: numberWidth,
        }}
      >
        <span
          style={{ fontSize: compact ? 28 : 46, fontFamily: 'Archivo', color: C.red, lineHeight: 0.95 }}
        >
          {value}
        </span>
        <span style={{ fontSize: compact ? 14 : 19, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.2 }}>
          {unit}
        </span>
      </div>
    </div>
  );
}

/** Внешняя рамка поста: небо, поля и порядок слоёв, одинаковые для всех. */
export function PostFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: POST_W,
        height: POST_H,
        display: 'flex',
        flexDirection: 'column',
        position: 'relative',
        background: `linear-gradient(180deg, ${C.paper} 0%, ${C.paperBottom} 100%)`,
        padding: '44px 48px 40px',
        fontFamily: 'PT Sans',
        color: C.onDark,
      }}
    >
      <Starfield />
      {/* Содержимое отдельным слоем поверх неба: без собственной позиции оно
          легло бы под абсолютный SVG и пропало бы целиком. */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          position: 'relative',
          width: '100%',
          height: '100%',
        }}
      >
        {children}
      </div>
    </div>
  );
}

/** Дата турнира одной строкой: «Nov 21-22, 2026». */
export function dateRange(start: string | null, end: string | null): string {
  if (!start) return '';
  const from = new Date(`${start}T00:00:00Z`);
  if (Number.isNaN(from.getTime())) return start;

  const month = from.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  const year = from.getUTCFullYear();

  if (!end || end === start) return `${month} ${from.getUTCDate()}, ${year}`;

  const to = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(to.getTime())) return `${month} ${from.getUTCDate()}, ${year}`;

  // Месяц повторяется только когда он действительно другой.
  if (to.getUTCMonth() === from.getUTCMonth() && to.getUTCFullYear() === year) {
    return `${month} ${from.getUTCDate()}-${to.getUTCDate()}, ${year}`;
  }
  const toMonth = to.toLocaleDateString('en-US', { month: 'short', timeZone: 'UTC' });
  return `${month} ${from.getUTCDate()} - ${toMonth} ${to.getUTCDate()}, ${year}`;
}

/** Короткая дата для строки: «Nov 15». */
export function shortDate(iso: string | null): string {
  if (!iso) return '';
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

export function num(value: number | null | undefined, digits = 1): string {
  return value === null || value === undefined || !Number.isFinite(value) ? '--' : value.toFixed(digits);
}
