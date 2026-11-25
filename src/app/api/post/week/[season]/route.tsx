import { ImageResponse } from 'next/og';
import { loadSeasonEvents, type SeasonEvent } from '@/lib/eventList';
import { countryCode, flagSrc, stateCode } from '@/lib/flags';
import { regionName } from '@/lib/regions';
import { weekOf } from '@/lib/seasonWeeks';
import { recapFonts } from '@/lib/recapAssets';
import worldOutline from '@/lib/worldOutline.json';
import countryPoints from '@/lib/countryPoints.json';
import { C, POST_H, POST_W, PostFooter, PostFrame, PostHeader } from '@/lib/postChrome';

/**
 * Что происходит на этой неделе, картинкой 1080x1350.
 *
 * Пост-анонс, а не итог: он выходит в понедельник и отвечает на единственный
 * вопрос, который на этой неделе вообще есть -- где играют. Поэтому он весь
 * про географию: карта с булавками по странам и список регионов под ней.
 *
 * Два блока, а не один список, потому что это два разных события. Квалификация
 * выводит команду на чемпионат штата или страны, и за ней следят из другого
 * полушария; лиговый митинг -- это вечер среди своих, и он интересен тем, кто
 * в этой лиге. Смешать их в один список значит соврать о весе строк.
 *
 * Неделя считается по воскресенью, которым она кончается. `weekOf` округляет к
 * ближайшей неделе, и понедельник 23 ноября от якоря отстоит на 10,1 недели --
 * то есть округляется в десятую, хотя идёт одиннадцатая. Воскресенье той же
 * недели даёт ровно 11 без всяких поправок.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Сколько строк регионов влезает под карту. */
const BARS = 8;

const MAP_H = 400;
const MAP_W = 1012;

/** Окно проекции: Антарктида и пустая Арктика обрезаны, команд там нет. */
const LON_MIN = -168;
const LON_MAX = 180;
const LAT_TOP = 72;
const LAT_BOTTOM = -52;

function projectX(lon: number): number {
  return ((lon - LON_MIN) / (LON_MAX - LON_MIN)) * MAP_W;
}

function projectY(lat: number): number {
  return ((LAT_TOP - lat) / (LAT_TOP - LAT_BOTTOM)) * MAP_H;
}

function ringPath(ring: number[][]): string {
  let d = '';
  for (let i = 0; i < ring.length; i += 1) {
    d += `${i === 0 ? 'M' : 'L'}${projectX(ring[i][0]).toFixed(1)},${projectY(ring[i][1]).toFixed(1)}`;
  }
  return `${d}Z`;
}

/** Якорь булавки для страны, из таблицы, собранной один раз по Natural Earth. */
function pointOf(iso: string): [number, number] | null {
  const table = (countryPoints as { points: Record<string, number[]> }).points;
  const hit = table[iso];
  return hit && hit.length === 2 ? [hit[0], hit[1]] : null;
}

/** Понедельник недели, в которую попадает дата. */
function mondayOf(date: Date): Date {
  const day = date.getUTCDay();
  // getUTCDay() даёт 0 в воскресенье, а неделя здесь считается с понедельника.
  const back = (day + 6) % 7;
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - back));
}

function iso(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function dayMonth(date: Date): string {
  return date.toLocaleDateString('en-US', { day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * Регион строки в списке лиговых митингов.
 *
 * Для США -- штат: восемь митингов по шести штатам это и есть содержание
 * блока, а строка «USA 8» не говорит ничего. Для остальных -- страна: у них
 * региона такого уровня в данных нет, и Румыния с одним митингом стоит
 * строкой целиком.
 */
function regionOf(event: SeasonEvent): { key: string; label: string; flags: string[] } | null {
  const cc = countryCode(event.country);
  if (!cc) return null;

  if (cc === 'US') {
    const sc = stateCode(event.country, event.state);
    const code = (event.state ?? '').trim().toUpperCase();
    if (!code) return null;
    return { key: `US-${code}`, label: regionName(`US${code}`), flags: sc ? [sc] : [] };
  }
  return { key: cc, label: event.country ?? cc, flags: [cc] };
}

interface Pin {
  cc: string;
  count: number;
  x: number;
  y: number;
  flagSrc: string;
}

/** Ширина плашки на глаз: счёт, флаг, код и поля. Точнее Satori не скажет. */
function chipWidth(cc: string): number {
  return 96 + cc.length * 19;
}

const CHIP_H = 44;

/**
 * Карта с булавками по странам.
 *
 * Плашка висит над точкой и прижимается внутрь кадра по краям, а если
 * налезает на уже поставленную -- опускается ниже. Без этого Канада и США на
 * одной неделе дают одну нечитаемую кляксу у верхнего края.
 */
function QualifierMap({ pins }: { pins: Pin[] }) {
  const placed: { pin: Pin; left: number; top: number; w: number }[] = [];

  for (const pin of pins) {
    const w = chipWidth(pin.cc);
    const left = Math.max(2, Math.min(MAP_W - w - 2, pin.x - w / 2));
    let top = Math.max(2, pin.y - CHIP_H - 16);
    // Пока плашка перекрывает чужую -- вниз на высоту строки.
    for (let guard = 0; guard < 8; guard += 1) {
      const clash = placed.some(
        (other) =>
          left < other.left + other.w + 6 &&
          other.left < left + w + 6 &&
          top < other.top + CHIP_H + 4 &&
          other.top < top + CHIP_H + 4,
      );
      if (!clash) break;
      top += CHIP_H + 6;
    }
    placed.push({ pin, left, top: Math.min(top, MAP_H - CHIP_H - 2), w });
  }

  return (
    <div style={{ display: 'flex', position: 'relative', width: MAP_W, height: MAP_H }}>
      <svg width={MAP_W} height={MAP_H} viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ display: 'flex' }}>
        {(worldOutline as { rings: number[][][] }).rings.map((ring, index) => (
          <path key={index} d={ringPath(ring)} fill="#23242b" stroke="#34363f" strokeWidth={0.7} />
        ))}
        {placed.map(({ pin, left, top, w }) => (
          <g key={`${pin.cc}-leader`}>
            {/* Поводок от плашки к точке: без него при сдвиге непонятно,
                к какой именно точке плашка относится. */}
            <line
              x1={left + w / 2}
              y1={top + CHIP_H}
              x2={pin.x}
              y2={pin.y}
              stroke={C.red}
              strokeWidth={2}
            />
            <circle cx={pin.x} cy={pin.y} r={7} fill={C.red} stroke="#ffffff" strokeWidth={2.5} />
          </g>
        ))}
      </svg>

      {placed.map(({ pin, left, top }) => (
        <div
          key={`${pin.cc}-chip`}
          style={{
            display: 'flex',
            position: 'absolute',
            left,
            top,
            height: CHIP_H,
            alignItems: 'center',
            gap: 8,
            padding: '0 12px 0 4px',
            borderRadius: 12,
            background: C.card,
            border: `1px solid ${C.lineStrong}`,
            boxShadow: '0 2px 6px rgba(0,0,0,0.35)',
          }}
        >
          <div
            style={{
              display: 'flex',
              width: 32,
              height: 32,
              borderRadius: 32,
              background: C.red,
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <span style={{ fontSize: 20, fontFamily: 'Archivo', color: C.onFill }}>{pin.count}</span>
          </div>
          <img
            src={pin.flagSrc}
            width={32}
            height={24}
            style={{ width: 32, height: 24, borderRadius: 3, objectFit: 'cover' }}
          />
          <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.ink }}>{pin.cc}</span>
        </div>
      ))}
    </div>
  );
}

export async function GET(request: Request, { params }: { params: Promise<{ season: string }> }) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;

  /**
   * Какую неделю показывать. По умолчанию текущую; `?from=YYYY-MM-DD` берёт
   * неделю, в которую попадает эта дата -- так пост пересобирается задним
   * числом, не дожидаясь понедельника.
   */
  const anchor = url.searchParams.get('from');
  const base = anchor && /^\d{4}-\d{2}-\d{2}$/.test(anchor) ? new Date(`${anchor}T00:00:00Z`) : new Date();
  if (Number.isNaN(base.getTime())) return new Response('Bad date', { status: 400 });

  const monday = mondayOf(base);
  const sunday = new Date(monday.getTime() + 6 * 86400000);
  const from = iso(monday);
  const to = iso(sunday);

  const [fonts, events] = await Promise.all([recapFonts(), loadSeasonEvents(season).catch(() => [])]);

  // Турнир попадает в неделю, если он в ней начинается: двухдневный турнир
  // принадлежит той неделе, в которую его объявили, а не обеим сразу.
  const thisWeek = events.filter((event) => event.start && event.start >= from && event.start <= to);
  const qualifiers = thisWeek.filter((event) => event.type === 'Qualifier');
  const meets = thisWeek.filter((event) => event.type === 'LeagueMeet');

  if (qualifiers.length === 0 && meets.length === 0) {
    return new Response('Nothing scheduled that week', { status: 404 });
  }

  // Булавки: страна и сколько в ней квалификаций. Порядок -- по убыванию, так
  // что место на карте первой занимает страна с самым плотным расписанием.
  const byCountry = new Map<string, number>();
  for (const event of qualifiers) {
    const cc = countryCode(event.country);
    if (cc) byCountry.set(cc, (byCountry.get(cc) ?? 0) + 1);
  }

  const pins: Pin[] = [...byCountry.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([cc, count]) => {
      const at = pointOf(cc);
      return at
        ? { cc, count, x: projectX(at[0]), y: projectY(at[1]), flagSrc: `${origin}${flagSrc(cc, 80)}` }
        : null;
    })
    .filter((pin): pin is Pin => pin !== null);

  const byRegion = new Map<string, { label: string; flags: string[]; count: number }>();
  for (const event of meets) {
    const region = regionOf(event);
    if (!region) continue;
    const row = byRegion.get(region.key) ?? { label: region.label, flags: region.flags, count: 0 };
    row.count += 1;
    byRegion.set(region.key, row);
  }

  const bars = [...byRegion.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  const shown = bars.slice(0, BARS);
  const mostMeets = Math.max(...shown.map((row) => row.count), 1);

  const states = [...byRegion.keys()].filter((key) => key.startsWith('US-')).length;
  const countries = byRegion.size - states;
  const spread = [
    states > 0 ? `${states} US state${states === 1 ? '' : 's'}` : null,
    countries > 0 ? `${countries} countr${countries === 1 ? 'y' : 'ies'}` : null,
  ]
    .filter(Boolean)
    .join(' + ');

  const week = weekOf(season, to) ?? 0;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="What's Up"
          accent="this Week"
          week={`Week ${week}`}
          date={`${dayMonth(monday)} - ${dayMonth(sunday)}`}
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            fontSize: 38,
            fontFamily: 'Archivo',
            color: C.red,
            marginTop: 20,
          }}
        >
          {qualifiers.length} QUALIFIER{qualifiers.length === 1 ? '' : 'S'} THIS WEEK
        </div>

        <div
          style={{
            display: 'flex',
            marginTop: 12,
            padding: 4,
            flexShrink: 0,
            borderRadius: 16,
            border: `1px solid ${C.lineStrong}`,
            background: 'rgba(255,255,255,0.04)',
          }}
        >
          <QualifierMap pins={pins} />
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'baseline',
            justifyContent: 'space-between',
            marginTop: 22,
          }}
        >
          <span style={{ fontSize: 38, fontFamily: 'Archivo', color: C.onDark }}>
            {meets.length} LEAGUE MEET{meets.length === 1 ? '' : 'S'}
          </span>
          {spread && <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.red }}>across {spread}</span>}
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: 12 }}>
          {shown.map((row) => (
            <div
              key={row.label}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 12,
                height: 52,
                padding: '0 16px',
                borderRadius: 14,
                background: C.card,
                border: `1px solid #ece6d0`,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 5, width: 44 }}>
                {row.flags.map((code) => (
                  <img
                    key={code}
                    src={`${origin}${flagSrc(code, 80)}`}
                    width={36}
                    height={27}
                    style={{ width: 36, height: 27, borderRadius: 3, objectFit: 'cover' }}
                  />
                ))}
              </div>
              <span style={{ fontSize: 27, fontFamily: 'Archivo', color: C.ink, width: 300 }}>
                {row.label}
              </span>
              <div style={{ display: 'flex', flex: 1, height: 22, alignItems: 'center' }}>
                <div
                  style={{
                    display: 'flex',
                    width: `${Math.max(12, (row.count / mostMeets) * 100)}%`,
                    height: 22,
                    borderRadius: 6,
                    background: row.count === mostMeets ? C.red : C.redBar,
                  }}
                />
              </div>
              <span style={{ fontSize: 30, fontFamily: 'Archivo', color: C.red, width: 44, textAlign: 'right' }}>
                {row.count}
              </span>
            </div>
          ))}
        </div>

        <div
          style={{
            display: 'flex',
            justifyContent: 'center',
            fontSize: 18,
            color: C.onDarkMuted,
            marginTop: 'auto',
            paddingTop: 12,
          }}
        >
          {bars.length > shown.length
            ? `Official events only. Top ${shown.length} of ${bars.length} regions shown.`
            : 'Official events only. Pin numbers show how many qualifiers share a country.'}
        </div>

        <PostFooter label="see every FTC event at" />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
