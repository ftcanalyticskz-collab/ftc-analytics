import { ImageResponse } from 'next/og';
import { tepTop } from '@/lib/stories';
import { countryCode, flagSrc } from '@/lib/flags';
import { recapFonts } from '@/lib/recapAssets';
import worldOutline from '@/lib/worldOutline.json';
import cityCoords from '@/lib/cityCoords.json';
import {
  C,
  POST_H,
  POST_W,
  PostFooter,
  PostFrame,
  PostHeader,
  cleanName,
  num,
} from '@/lib/postChrome';

/**
 * Где FTC сильнее всего, картинкой 1080x1350.
 *
 * Ответ даётся по городам, а не по странам и не по регионам провайдера, и в
 * этом весь смысл поста. Страна отвечает «где команд много», регион
 * провайдера -- «как нарезана административная карта»; а сила держится на
 * городских сообществах: Чикаго, Шанхай, Алматы. Такой срез не виден ни в
 * одном готовом рейтинге.
 *
 * Величина -- средний npOPR пятёрки сильнейших команд города, а не среднее по
 * всем. Среднее по городу со ста командами и по городу с шестью -- величины
 * разной природы: у первого в него входит длинный хвост, и сильный город
 * всегда проигрывал бы маленькому. Пятёрка отвечает на вопрос «кого этот
 * город выставляет наверх», а он и задан в заголовке.
 *
 * Порог -- пять команд с результатом. Без него первым встанет город с одной
 * сильной командой, и список перестанет быть о городах.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Сколько строк в каждой колонке. */
const PER_COLUMN = 10;

/** Пятёрка, по которой считается сила города. */
const SAMPLE = 5;

/**
 * Сколько строк рейтинга разбирать.
 *
 * Весь ранжированный состав сезона, а не верхушка. На тысяче строк порог в
 * пять команд проходили девятнадцать городов -- список выглядел как случайная
 * выборка, потому что ей и был: город с шестью крепкими, но не топовыми
 * командами в тысячу просто не попадал.
 *
 * `tepTop` ходит страницами по пятьдесят, псевдонимами в одном запросе, так
 * что это по-прежнему один круг к провайдеру -- просто длинный.
 */
const DEPTH = 6000;

const MIN_TEAMS = 5;

/**
 * Плоская карта непрерывным heatmap, без глобуса.
 *
 * Глобус честно показывал охват, но прятал половину точек за горизонтом и
 * требовал вращения, которого в статичной картинке нет. Сплошное пятно вместо
 * изолированных точек свечения -- потому что сила города размазана по его
 * окрестности, а не висит в одной координате; `feGaussianBlur` на слое пятен
 * (примитив подтверждён отдельной проверкой) сливает соседние города в одно
 * пятно именно там, где они и правда кучкуются.
 */
const MAP_W = 984;
const MAP_H = 480;

interface Window {
  lonMin: number;
  lonMax: number;
  latMin: number;
  latMax: number;
}

const WORLD: Window = { lonMin: -170, lonMax: 150, latMin: -40, latMax: 68 };
const US: Window = { lonMin: -125, lonMax: -66, latMin: 24, latMax: 49 };

function projectX(lon: number, win: Window): number {
  return ((lon - win.lonMin) / (win.lonMax - win.lonMin)) * MAP_W;
}

function projectY(lat: number, win: Window): number {
  return ((win.latMax - lat) / (win.latMax - win.latMin)) * MAP_H;
}

/** Координаты города из таблицы, собранной один раз скриптом. */
function lonLat(metro: Metro): [number, number] | null {
  // JSON-импорт даёт `number[]`, а не кортеж, и приводить его напрямую нельзя:
  // длина массива из файла типом не гарантирована. Проверяем её один раз здесь.
  const table = (cityCoords as { coords: Record<string, number[]> }).coords;
  const hit = table[`${metro.city}|${metro.state ?? ''}|${metro.country ?? ''}`];
  return hit && hit.length === 2 ? [hit[0], hit[1]] : null;
}

/** Цвет пятна по доле силы: холоднее -- слабее, краснее -- сильнее, как в легенде. */
function heatColor(share: number): string {
  const cool: [number, number, number] = [58, 99, 140];
  const mid: [number, number, number] = [242, 184, 74];
  const hot: [number, number, number] = [216, 35, 42];
  const lerp = (a: [number, number, number], b: [number, number, number], t: number) =>
    a.map((v, i) => Math.round(v + (b[i] - v) * t)) as [number, number, number];
  const [r, g, b] = share < 0.5 ? lerp(cool, mid, share / 0.5) : lerp(mid, hot, (share - 0.5) / 0.5);
  return `rgb(${r},${g},${b})`;
}

function Heatmap({ metros, marked, win, worldwide }: { metros: Metro[]; marked: number; win: Window; worldwide: boolean }) {
  const strongest = metros[0]?.strength ?? 1;
  const mostTeams = Math.max(...metros.map((m) => m.teams), 1);

  const placed = metros
    .map((metro) => ({ metro, at: lonLat(metro) }))
    .filter((row): row is { metro: Metro; at: [number, number] } => row.at !== null)
    .map((row) => ({ ...row, x: projectX(row.at[0], win), y: projectY(row.at[1], win) }));

  /**
   * Пины, которые не налезают друг на друга -- место по силе, не по тесноте.
   */
  const MIN_GAP = 22;
  const labelled: { metro: Metro; x: number; y: number; place: number }[] = [];
  placed.slice(0, marked).forEach((row, index) => {
    const crowded = labelled.some((other) => Math.hypot(other.x - row.x, other.y - row.y) < MIN_GAP);
    if (!crowded) labelled.push({ metro: row.metro, x: row.x, y: row.y, place: index + 1 });
  });

  const legendW = 260;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: MAP_W }}>
      <div style={{ display: 'flex', position: 'relative', width: MAP_W, height: MAP_H }}>
        <svg width={MAP_W} height={MAP_H} viewBox={`0 0 ${MAP_W} ${MAP_H}`} style={{ display: 'flex' }}>
          <defs>
            <filter id="heat-blur" x="-60%" y="-60%" width="220%" height="220%">
              <feGaussianBlur stdDeviation="13" />
            </filter>
          </defs>

          <rect x={0} y={0} width={MAP_W} height={MAP_H} rx={18} fill="#14151e" />

          {/* Контуры суши -- под пятнами, чтобы читалось «где», а не только «насколько». */}
          {(worldOutline as { rings: number[][][] }).rings.map((ring, index) => (
            <path
              key={`land-${index}`}
              d={ring.map(([lon, lat], i) => `${i ? 'L' : 'M'}${projectX(lon, win).toFixed(1)},${projectY(lat, win).toFixed(1)}`).join(' ')}
              fill="none"
              stroke="#363a4e"
              strokeWidth={1}
            />
          ))}

          {/* Непрерывное пятно: размытые круги по силе города сливаются в один рельеф. */}
          <g filter="url(#heat-blur)">
            {placed.map(({ metro, x, y }) => {
              const share = metro.strength / strongest;
              const radius = 20 + 30 * Math.sqrt(metro.teams / mostTeams);
              return (
                <circle key={`${metro.city}:${metro.country}:blob`} cx={x} cy={y} r={radius} fill={heatColor(share)} fillOpacity={0.8} />
              );
            })}
          </g>

          {/* Тонкие связи между городами -- только в мировом варианте: карта сетей, а не список точек. */}
          {worldwide &&
            labelled.slice(1).map((row) => (
              <line
                key={`link-${row.metro.city}:${row.metro.country}`}
                x1={labelled[0].x}
                y1={labelled[0].y}
                x2={row.x}
                y2={row.y}
                stroke="#9aa0c0"
                strokeWidth={1.4}
                strokeOpacity={0.7}
                strokeDasharray="2 5"
              />
            ))}
        </svg>

        {labelled.map(({ metro, x, y, place }) => {
          const topTier = place <= 10;
          return (
            <div
              key={`${metro.city}:${metro.country}:pin`}
              style={{
                display: 'flex',
                position: 'absolute',
                left: x - 13,
                top: y - 13,
                width: 26,
                height: 26,
                borderRadius: 26,
                alignItems: 'center',
                justifyContent: 'center',
                background: topTier ? (worldwide ? '#14151a' : place <= 3 ? C.red : '#14151a') : 'transparent',
                border: topTier ? '2px solid #ffffff' : '2px solid #9aa0b8',
                color: topTier ? '#ffffff' : '#9aa0b8',
                fontSize: 13,
                fontFamily: 'Archivo',
              }}
            >
              {place}
            </div>
          );
        })}
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginTop: 10 }}>
        <span style={{ fontSize: 13, color: C.onDarkMuted }}>weaker</span>
        <svg width={legendW} height={10} style={{ display: 'flex' }}>
          <defs>
            <linearGradient id="legend-grad" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor={heatColor(0)} />
              <stop offset="50%" stopColor={heatColor(0.5)} />
              <stop offset="100%" stopColor={heatColor(1)} />
            </linearGradient>
          </defs>
          <rect x={0} y={0} width={legendW} height={10} rx={5} fill="url(#legend-grad)" />
        </svg>
        <span style={{ fontSize: 13, color: C.onDarkMuted }}>stronger</span>
      </div>
    </div>
  );
}

interface Metro {
  city: string;
  state: string | null;
  country: string | null;
  strength: number;
  teams: number;
}

function Row({ place, metro, origin }: { place: number; metro: Metro; origin: string }) {
  const cc = countryCode(metro.country);
  // Город с штатом, как в оригинале: «Austin, TX» -- иначе одноимённые города
  // разных штатов в списке неразличимы.
  const title = metro.state && cc === 'US' ? `${metro.city}, ${metro.state}` : metro.city;

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        padding: '7px 12px 7px 6px',
        borderRadius: 14,
        background: C.card,
        border: '1px solid #ece6d0',
        boxShadow: '0 2px 4px rgba(0,0,0,0.09)',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 32,
          height: 32,
          borderRadius: 10,
          background: place <= 3 ? C.red : C.ink,
          color: '#ffffff',
          fontSize: 17,
          fontFamily: 'Archivo',
        }}
      >
        {place}
      </div>

      <div style={{ display: 'flex', width: 40, justifyContent: 'center' }}>
        {cc && (
          <img
            src={`${origin}${flagSrc(cc, 80)}`}
            width={30}
            height={23}
            style={{ width: 30, height: 23, borderRadius: 3, objectFit: 'cover' }}
          />
        )}
      </div>

      <span
        style={{
          display: 'flex',
          flex: 1,
          fontSize: 22,
          fontFamily: 'Archivo',
          color: C.ink,
          overflow: 'hidden',
        }}
      >
        {cleanName(title, 20)}
      </span>

      <span style={{ fontSize: 27, fontFamily: 'Archivo', color: C.red }}>
        {num(metro.strength, 0)}
      </span>
      <span
        style={{
          display: 'flex',
          justifyContent: 'flex-end',
          width: 78,
          fontSize: 14,
          color: C.muted,
        }}
      >
        {`${metro.teams} teams`}
      </span>
    </div>
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string }> },
) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const url = new URL(request.url);
  const origin = url.origin;
  /** `?scope=us` -- тот же пост, но только по США, как второй слайд оригинала. */
  const usOnly = url.searchParams.get('scope') === 'us';

  const [fonts, top] = await Promise.all([recapFonts(), tepTop(season, 'npOpr', DEPTH)]);
  if (!top) return new Response('No ranking yet', { status: 404 });

  /**
   * Команда считается один раз, по лучшему турниру: рейтинг помечает такие
   * строки ненулевым местом, остальные -- нулём. Без этого город, где прошло
   * три турнира, получал бы свои команды по три раза.
   */
  const byCity = new Map<string, { oprs: number[]; state: string | null; country: string | null; city: string }>();

  for (const entry of top.rows) {
    if (entry.filterSkipRank <= 0) continue;
    const place = entry.data.team?.location;
    const city = place?.city?.trim();
    const opr = entry.data.stats?.opr?.totalPointsNp;
    if (!city || typeof opr !== 'number') continue;
    if (usOnly && countryCode(place?.country ?? null) !== 'US') continue;

    // Ключ со страной: Кембридж в Массачусетсе и Кембридж в Англии -- разные
    // города, и складывать их в одну строку нельзя.
    const key = `${city}|${place?.state ?? ''}|${place?.country ?? ''}`;
    const bucket = byCity.get(key) ?? {
      oprs: [],
      state: place?.state ?? null,
      country: place?.country ?? null,
      city,
    };
    bucket.oprs.push(opr);
    byCity.set(key, bucket);
  }

  const metros: Metro[] = [...byCity.values()]
    .filter((bucket) => bucket.oprs.length >= MIN_TEAMS)
    .map((bucket) => {
      const best = [...bucket.oprs].sort((a, b) => b - a).slice(0, SAMPLE);
      return {
        city: bucket.city,
        state: bucket.state,
        country: bucket.country,
        strength: best.reduce((sum, value) => sum + value, 0) / best.length,
        teams: bucket.oprs.length,
      };
    })
    .sort((a, b) => b.strength - a.strength);

  if (metros.length === 0) return new Response('Not enough data yet', { status: 404 });

  const shown = metros.slice(0, PER_COLUMN * 2);
  const left = shown.slice(0, PER_COLUMN);
  const right = shown.slice(PER_COLUMN);

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader title="Strength Radar" accent="Map" />

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 12 }}>
          <span style={{ fontSize: 46, fontFamily: 'Archivo', color: C.onDark }}>
            WHERE FTC IS STRONGEST
          </span>
          <span style={{ fontSize: 19, color: C.onDarkMuted, marginTop: 3 }}>
            {`avg npOPR of a city's top ${SAMPLE} teams  •  glow size = number of teams`}
          </span>
        </div>

        {/* Карта над списком: она отвечает на «где» и «насколько широко», список -- на «сколько». */}
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
          <Heatmap metros={shown} marked={PER_COLUMN * 2} win={usOnly ? US : WORLD} worldwide={!usOnly} />
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 4 }}>
          <span style={{ fontSize: 17, color: C.onDarkMuted }}>
            {`${metros.length} cities with ${MIN_TEAMS}+ ranked teams${usOnly ? ' in the US' : ' worldwide'}`}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 12, marginTop: 18 }}>
          {[left, right].map((column, side) => (
            <div key={side} style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 7 }}>
              {column.map((metro, index) => (
                <Row
                  key={`${metro.city}:${metro.country}`}
                  place={side * PER_COLUMN + index + 1}
                  metro={metro}
                  origin={origin}
                />
              ))}
            </div>
          ))}
        </div>

        <PostFooter />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
