import { POST_H, POST_W } from './postChrome';
import { siteHost } from './site';

/**
 * Светлая обвязка постеров -- вторая колодка рядом с `postChrome`.
 *
 * `postChrome` -- тёмная: звёздное небо, красный акцент, знак «FTCAnalytics».
 * Здесь всё наоборот: бумага #F1F9FB, бирюзовый акцент, знак-радар. Это не
 * вкусовая правка той же обвязки, а отдельный бланк, и держать его отдельно
 * обязательно: тёмные посты уже выпущены, и общий модуль пришлось бы ветвить
 * в каждом узле.
 *
 * Все числа ниже сняты замером по образцам и записаны в
 * `press/posts/LIGHT_POSTER_SYSTEM.md`. Менять их здесь, не поправив там, --
 * значит развести описание и код.
 *
 * Satori не знает переменных CSS и наследования шрифта: цвета числами,
 * `fontFamily` на каждом узле, где он важен.
 */

export { POST_H, POST_W };

/** Поля постера. Контент лежит в x = 54…1026. */
export const PAD = 54;

/** Палитра. */
export const F = {
  paper: '#F1F9FB',
  teal: '#00899B',
  ink: '#131210',
  red: '#D81B2A',
  card: '#FFFFFF',
  hairline: '#D8D8D0',
  muted: '#5A6A6E',
  land: '#EDEFEA',
  country: '#DFF1F3',
  pinGrey: '#B9C0B9',
  badge: '#F5D417',
  onFill: '#FFFFFF',
} as const;

/**
 * shortcut: display-начертание здесь Archivo Black, а в образцах -- переменный
 * Archivo при wght 900 / wdth 93% (в подвале 80%). Satori переменные оси не
 * понимает, поэтому строки выйдут примерно на 10% шире образца: «TEAMS TO
 * WATCH» 620px вместо 555px. Чинится статическим узким начертанием (сборка
 * Archivo с зафиксированным wdth) в `recapAssets`; до тех пор кегли ниже
 * подобраны так, чтобы строки всё равно влезали в поля.
 */
const DISPLAY = 'Archivo';

/**
 * Знак: радар.
 *
 * Два кольца, точка в центре и красный сектор от двенадцати к двум часам.
 * Рисуется, а не кладётся картинкой: в шапке он стоит в одном ряду с текстом,
 * и при смене кегля обязан меняться вместе с ним.
 */
export function RadarMark({ size = 52 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <circle cx="50" cy="50" r="45" fill="none" stroke={F.ink} strokeWidth="5" />
      <circle cx="50" cy="50" r="24" fill="none" stroke={F.ink} strokeWidth="4" />
      <path d="M50 50 L50 8 A42 42 0 0 1 86 29 Z" fill={F.red} />
      <circle cx="50" cy="50" r="7" fill={F.ink} />
    </svg>
  );
}

/**
 * Знак FIRST -- заглушка на месте аватарки.
 *
 * Рисуется фигурами прямо здесь, а не берётся с маршрута аватарки: тот отдаёт
 * заглушку в SVG, а `teamAvatar` SVG отбрасывает, потому что Satori его в
 * `<img>` не разворачивает. Так заглушка до постера не доезжала вовсе.
 *
 * Команда без аватарки -- всё равно команда FIRST, и одинаковый узнаваемый
 * значок в списке спокойнее, чем плитка с её номером: номер и так стоит
 * строкой правее, а на плитке он читался бы как логотип, который команда
 * себе выбрала.
 */
export function FirstMark({ size = 76 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40">
      <rect width="40" height="40" rx={40} fill="#141518" />
      <g transform="translate(20 20)">
        <path d="M-11.5 3.4 L-4.6 -7.2 L-0.6 -1.2 L-4.6 4.8 L-0.6 10.6 L-7.5 10.6 Z" fill="#ED1C24" />
        <path d="M11.5 3.4 L4.6 -7.2 L0.6 -1.2 L4.6 4.8 L0.6 10.6 L7.5 10.6 Z" fill="#0066B3" />
        <path d="M-3.2 -9.8 L0 -14.2 L3.2 -9.8 L0 -5.4 Z" fill="#B9BDC3" />
      </g>
    </svg>
  );
}

/**
 * Аватарка команды, а где её нет -- знак FIRST.
 *
 * Круг, а не квадрат: так набран бланк, и круглая плитка не сливается с
 * прямоугольной карточкой, на которой лежит.
 */
export function LightAvatar({ src, size = 76 }: { src?: string | null; size?: number }) {
  if (!src) return <FirstMark size={size} />;

  return (
    <img
      src={src}
      width={size}
      height={size}
      style={{ width: size, height: size, borderRadius: size, objectFit: 'cover' }}
    />
  );
}

/** Листок календаря -- значок при номере недели. */
export function CalendarGlyph({ size = 66 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 48 48">
      <rect x="4" y="9" width="40" height="35" rx="5" fill={F.ink} />
      <rect x="11" y="3" width="6" height="11" rx="3" fill={F.ink} />
      <rect x="31" y="3" width="6" height="11" rx="3" fill={F.ink} />
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3].map((col) => (
          <rect
            key={`${row}-${col}`}
            x={9 + col * 8.2}
            y={23 + row * 6.6}
            width={5}
            height={4}
            rx={1}
            fill={F.paper}
          />
        )),
      )}
    </svg>
  );
}

/**
 * Шапка: знак и рубрика слева, бейдж сезона, календарь, флаг страны.
 *
 * Рубрика стоит под знаком, а не рядом: «What's Up this Week» в одной строке
 * с «FTCAnalytics» читалось бы как часть названия.
 *
 * Межстрочное 1.52 -- не вкус, а замер: в образце строка знака и строка
 * рубрики вместе занимают 118px по краске, и при обычном 1.2 блок выходит на
 * двадцать пикселей ниже, отчего вся шапка садится.
 *
 * Адреса картинок абсолютные. Satori не знает, с какой страницы его позвали,
 * и на относительный `/seasons/2026.png` отвечает пятисоткой на весь пост.
 */
export function LightHeader({
  title,
  accent,
  week,
  dates,
  badgeSrc,
  flagSrc,
}: {
  /** Первое слово рубрики, чёрным. */
  title: string;
  /** Второе слово, бирюзовым. */
  accent?: string;
  /** `W11`. */
  week?: string;
  /** `NOV 23-29`. */
  dates?: string;
  /** Бейдж сезона, `${origin}/seasons/2026.png`. */
  badgeSrc?: string;
  /** Флаг страны, `${origin}/flags/kz-80.png`. */
  flagSrc?: string;
}) {
  return (
    <div
      style={{
        height: 119,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            fontSize: 44,
            lineHeight: 1.52,
            fontFamily: DISPLAY,
          }}
        >
          <RadarMark />
          <span style={{ display: 'flex' }}>
            <span style={{ color: F.ink }}>FTC</span>
            <span style={{ color: F.red }}>Analytics</span>
          </span>
        </div>
        <span style={{ display: 'flex', fontSize: 36, lineHeight: 1.52, fontFamily: DISPLAY }}>
          <span style={{ color: F.ink }}>{title}</span>
          {accent && <span style={{ color: F.teal }}>&nbsp;{accent}</span>}
        </span>
      </div>

      {badgeSrc && <img src={badgeSrc} height={84} style={{ height: 84 }} />}

      {week && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <CalendarGlyph />
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ fontSize: 40, fontFamily: DISPLAY, color: F.teal, lineHeight: 1.02 }}>
              {week}
            </span>
            {dates && (
              <span style={{ fontSize: 34, fontFamily: DISPLAY, color: F.ink, lineHeight: 1.02 }}>
                {dates}
              </span>
            )}
          </div>
        </div>
      )}

      {flagSrc && <img src={flagSrc} width={80} style={{ width: 80 }} />}
    </div>
  );
}

/** Бирюзовая черта под шапкой. Только у типов с двухэтажной шапкой. */
export function LightRule() {
  return <div style={{ display: 'flex', height: 6, background: F.teal, marginTop: 33 }} />;
}

/**
 * Заголовок постера: одна строка чёрным, вторая -- бирюзовым.
 *
 * Вторая строка необязательна: «TEAMS TO WATCH» стоит одной, а «WHERE
 * KAZAKHSTAN PLAYS / THIS WEEK» -- двумя, и перенос в них смысловой, а не по
 * месту, поэтому он задаётся вызывающим, а не шириной блока.
 */
export function LightTitle({
  first,
  second,
  subtitle,
  marginTop = 29,
}: {
  first: string;
  second?: string;
  subtitle?: string;
  marginTop?: number;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop }}>
      <span style={{ fontSize: 62, fontFamily: DISPLAY, color: F.ink, lineHeight: 1 }}>
        {first}
      </span>
      {second && (
        <span style={{ fontSize: 62, fontFamily: DISPLAY, color: F.teal, lineHeight: 1, marginTop: 13 }}>
          {second}
        </span>
      )}
      {subtitle && (
        <span style={{ fontSize: 27, fontFamily: DISPLAY, color: F.muted, marginTop: 20 }}>
          {subtitle}
        </span>
      )}
    </div>
  );
}

/** Рубрика над списком: `TOP 7 BY COUNTRY RANK`. */
export function LightEyebrow({ children, marginTop = 31 }: { children: string; marginTop?: number }) {
  return (
    <span
      style={{
        fontSize: 26,
        fontFamily: DISPLAY,
        letterSpacing: 1.5,
        color: F.muted,
        marginTop,
      }}
    >
      {children}
    </span>
  );
}

/**
 * Белая карточка строки.
 *
 * Тень, а не рамка: семь рамок подряд на бумаге сливаются в сетку, тень
 * оставляет строки отдельными предметами.
 */
export function LightCard({
  children,
  height,
  padding = '0 14px 0 18px',
}: {
  children: React.ReactNode;
  height?: number;
  padding?: string;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        height,
        padding,
        borderRadius: 16,
        background: F.card,
        boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
      }}
    >
      {children}
    </div>
  );
}

/**
 * Подпись внизу: куда идти за остальным.
 *
 * Черта ровно по ширине строки, а не по ширине контента -- так на бланке.
 * Поэтому блок центрируется целиком, а черта внутри него растягивается на
 * 100%: ширину ей задаёт строка, а не поле.
 */
export function LightFooter({ label = 'see every FTC Team and Event at', host }: { label?: string; host?: string }) {
  return (
    <div style={{ display: 'flex', justifyContent: 'center', marginTop: 'auto' }}>
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {/* 32, не 42: при 42 строка шире полей (1080 - 2*54), и слова
            обрезались по краям кадра. */}
        <div style={{ display: 'flex', fontSize: 32, fontFamily: DISPLAY }}>
          <span style={{ color: F.ink }}>{label}&nbsp;</span>
          <span style={{ color: F.red }}>{host ?? siteHost()}</span>
        </div>
        <div style={{ display: 'flex', width: '100%', height: 4, background: F.ink, marginTop: 4 }} />
      </div>
    </div>
  );
}

/** Внешняя рамка: бумага, поля и порядок слоёв, одинаковые для всех светлых постов. */
export function LightFrame({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        width: POST_W,
        height: POST_H,
        display: 'flex',
        flexDirection: 'column',
        background: F.paper,
        padding: `18px ${PAD}px 24px`,
        fontFamily: 'PT Sans',
        color: F.ink,
      }}
    >
      {children}
    </div>
  );
}
