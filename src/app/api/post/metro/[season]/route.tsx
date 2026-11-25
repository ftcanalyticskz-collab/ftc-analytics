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
 * Карта мира равнопромежуточной проекцией.
 *
 * Самая простая из проекций: долгота и широта ложатся на оси линейно, без
 * тригонометрии. Для радарной карты этого достаточно -- она отвечает на
 * вопрос «где», а не «какой площади Гренландия», и ради честных площадей
 * тащить сюда проекцию посложнее значило бы платить за то, чего на картинке
 * никто не измеряет.
 *
 * Окно по широте обрезано сверху и снизу: на полной карте треть кадра
 * занимают Антарктида и пустая Арктика, где команд FTC нет ни одной.
 */
const MAP_W = 1012;
const MAP_H = 376;

/**
 * Окно проекции: какой кусок глобуса попадает в кадр.
 *
 * У мировой карты верх и низ обрезаны -- на полной треть кадра занимают
 * Антарктида и пустая Арктика, где команд FTC нет ни одной. У американской
 * окно своё: показывать весь мир ради списка из одних штатов бессмысленно,
 * на нём не видно даже, какой город где.
 *
 * Высота кадра одна на оба окна, а ширина подгоняется под неё, чтобы карта не
 * растягивалась: у США окно вытянуто иначе, чем у мира.
 */
interface Window {
  lonMin: number;
  lonMax: number;
  latTop: number;
  latBottom: number;
}

const WORLD: Window = { lonMin: -180, lonMax: 180, latTop: 76, latBottom: -58 };
const US: Window = { lonMin: -127, lonMax: -66, latTop: 50, latBottom: 24 };

function frameWidth(win: Window): number {
  const wide = (MAP_H * (win.lonMax - win.lonMin)) / (win.latTop - win.latBottom);
  return Math.min(MAP_W, Math.round(wide));
}

function projectX(lon: number, win: Window): number {
  return ((lon - win.lonMin) / (win.lonMax - win.lonMin)) * frameWidth(win);
}

function projectY(lat: number, win: Window): number {
  return ((win.latTop - lat) / (win.latTop - win.latBottom)) * MAP_H;
}

/** Контур страны одной командой пути; точки уже округлены в файле. */
function ringPath(ring: number[][], win: Window): string {
  let d = '';
  for (let i = 0; i < ring.length; i += 1) {
    const x = projectX(ring[i][0], win).toFixed(1);
    const y = projectY(ring[i][1], win).toFixed(1);
    d += `${i === 0 ? 'M' : 'L'}${x},${y}`;
  }
  return `${d}Z`;
}

/** Координаты города из таблицы, собранной один раз скриптом. */
function lonLat(metro: Metro): [number, number] | null {
  // JSON-импорт даёт `number[]`, а не кортеж, и приводить его напрямую нельзя:
  // длина массива из файла типом не гарантирована. Проверяем её один раз здесь.
  const table = (cityCoords as { coords: Record<string, number[]> }).coords;
  const hit = table[`${metro.city}|${metro.state ?? ''}|${metro.country ?? ''}`];
  return hit && hit.length === 2 ? [hit[0], hit[1]] : null;
}

/**
 * Карта со свечением в точках городов.
 *
 * Размер пятна -- по числу команд, цвет -- по силе. Две величины в одном
 * знаке, как на бланке, с которого это списано: большое бледное пятно значит
 * «тут много команд, но средних», маленькое яркое -- «мало, но сильные».
 */
function RadarMap({ metros, marked, win }: { metros: Metro[]; marked: number; win: Window }) {
  const strongest = metros[0]?.strength ?? 1;
  const mostTeams = Math.max(...metros.map((m) => m.teams), 1);

  const placed = metros
    .map((metro) => ({ metro, at: lonLat(metro) }))
    .filter((row): row is { metro: Metro; at: [number, number] } => row.at !== null);

  const map = (
    <svg
      width={frameWidth(win)}
      height={MAP_H}
      viewBox={`0 0 ${frameWidth(win)} ${MAP_H}`}
      style={{ display: 'flex' }}
    >
      <defs>
        {['hot', 'warm', 'mild'].map((tone, index) => (
          <radialGradient key={tone} id={`glow-${tone}`}>
            <stop
              offset="0%"
              stopColor={['rgba(216,35,42,0.95)', 'rgba(230,110,40,0.85)', 'rgba(245,190,60,0.7)'][index]}
            />
            <stop
              offset="100%"
              stopColor={['rgba(216,35,42,0)', 'rgba(230,110,40,0)', 'rgba(245,190,60,0)'][index]}
            />
          </radialGradient>
        ))}
      </defs>

      {/* Суша. Тёмно-серая, а не чёрная: на чёрном небе её край пропадает,
          и свечение повисает в пустоте. */}
      {(worldOutline as { rings: number[][][] }).rings.map((ring, index) => (
        <path key={index} d={ringPath(ring, win)} fill="#23242b" stroke="#34363f" strokeWidth={0.7} />
      ))}

      {/* Свечение -- под номерами, чтобы цифры не тонули в нём. */}
      {placed.map(({ metro, at }) => {
        const share = metro.strength / strongest;
        const tone = share > 0.82 ? 'hot' : share > 0.62 ? 'warm' : 'mild';
        const radius = 16 + 30 * Math.sqrt(metro.teams / mostTeams);
        return (
          <circle
            key={`${metro.city}:${metro.country}:glow`}
            cx={projectX(at[0], win)}
            cy={projectY(at[1], win)}
            r={radius}
            fill={`url(#glow-${tone})`}
          />
        );
      })}

    </svg>
  );

  /**
   * Номера -- обычными блоками поверх карты, а не текстом внутри SVG.
   *
   * Satori отвечает на `<text>` отказом: «nodes are not currently supported,
   * please convert them to <path>». Переводить цифры в кривые ради трёх
   * десятков плашек -- работа на ровном месте; блок с тем же шрифтом встаёт
   * туда же и остаётся редактируемым.
   *
   * Подписаны только верхние: тридцать плашек на такой карте слипаются в одно
   * пятно и перестают что-либо подписывать.
   */
  /**
   * Пины, которые не налезают друг на друга.
   *
   * В Мичигане шесть городов из двадцати лежат в сорока километрах друг от
   * друга: на карте шириной в тысячу точек это одна клякса, из которой торчит
   * верхний номер, а пять нижних не видно вовсе -- и подписи перестают
   * подписывать. Пин ставится, только если рядом ещё никого нет; у кого место
   * занято, остаётся свечение, но без номера.
   *
   * Порядок обхода -- по силе, так что место достаётся тому, кто выше в
   * списке: пропасть может двадцатый, но не первый.
   */
  const MIN_GAP = 26;
  const labelled: { metro: Metro; at: [number, number]; place: number }[] = [];
  placed.slice(0, marked).forEach(({ metro, at }, index) => {
    const x = projectX(at[0], win);
    const y = projectY(at[1], win);
    const crowded = labelled.some(
      (other) =>
        Math.hypot(projectX(other.at[0], win) - x, projectY(other.at[1], win) - y) < MIN_GAP,
    );
    if (!crowded) labelled.push({ metro, at, place: index + 1 });
  });

  return (
    <div style={{ display: 'flex', position: 'relative', width: frameWidth(win), height: MAP_H }}>
      {map}
      {labelled.map(({ metro, at, place }) => (
        <div
          key={`${metro.city}:${metro.country}:pin`}
          style={{
            display: 'flex',
            position: 'absolute',
            left: projectX(at[0], win) - 14,
            top: projectY(at[1], win) - 14,
            width: 28,
            height: 28,
            borderRadius: 28,
            alignItems: 'center',
            justifyContent: 'center',
            background: place <= 3 ? C.red : '#14151a',
            border: '2px solid #ffffff',
            color: '#ffffff',
            fontSize: 15,
            fontFamily: 'Archivo',
          }}
        >
          {place}
        </div>
      ))}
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

  const [fonts, top] = await Promise.all([recapFonts(), tepTop(season, 'totalPointsNpOpr', DEPTH)]);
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

        {/* Карта над списком: она отвечает на «где», список -- на «сколько». */}
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
          <RadarMap metros={shown} marked={PER_COLUMN * 2} win={usOnly ? US : WORLD} />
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
