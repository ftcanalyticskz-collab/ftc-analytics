import { cached } from './cache';
import { config } from './config';
import { awardMeta, allianceRole, isMajor, placementLabel } from './awards';
import { getLandingOverview, type LandingEvent, type LandingRecord } from './landing';
import { diffSnapshots, readSnapshot, type PulseDelta, type PulseSnapshot } from './pulse';
import { regionName } from './regions';

/**
 * FTC Today -- лента того, что происходит в FTC по миру.
 *
 * Главное правило здесь одно: ни одна запись в ленте не придумана. Каждая
 * выводится либо из текущего состояния данных провайдера, либо из разницы между
 * двумя слепками сезона (`pulse.ts`). Прогноз, предположение и «вероятно»
 * в ленту не попадают вовсе -- для них есть раздел прогнозов, где так и
 * написано.
 *
 * Отсюда и устройство модуля. Большая часть записей -- пересказ состояния:
 * турнир кончился, значит у него есть победитель, финалист и награды; турнир в
 * субботу, значит он ближайший. Такие записи собираются на каждый запрос и
 * всегда верны, потому что это не утверждения о прошлом. Записи вида «рекорд
 * побит» или «сменился лидер» состояния не имеют -- их даёт только дельта
 * слепков, и если прошлого слепка нет, их просто не будет.
 *
 * Текст записи здесь не собирается. Запись несёт разобранные поля -- вид,
 * турнир, команды, число, -- а фразу строит компонент из словаря. Иначе лента
 * существовала бы на одном языке, а сайт на двух.
 */

/** Что за событие. От вида зависит и фраза, и значок, и вес. */
export type FeedKind =
  | 'eventLive'
  | 'eventRecap'
  | 'topScore'
  | 'recordBroken'
  | 'recordStanding'
  | 'rankLeader'
  | 'regionGrowth'
  | 'teamGrowth'
  | 'upcoming';

/** Полоса ленты: идёт сейчас, уже было, ещё будет. */
export type FeedBucket = 'live' | 'past' | 'future';

export interface FeedTeam {
  number: number;
  name: string | null;
  country: string | null;
  /** Роль в альянсе или место в судейской награде, когда она есть. */
  role: string | null;
}

export interface FeedEvent {
  code: string;
  name: string;
  type: string | null;
  start: string | null;
  end: string | null;
  city: string | null;
  country: string | null;
}

/**
 * Итоги турнира: то, ради чего на страницу турнира и заходят.
 *
 * Сведено в одну запись, а не в четыре -- победитель, финалист, Inspire,
 * остальные награды. Четыре карточки об одном турнире подряд выглядят как
 * четыре новости, и за ними не видно остальных турниров дня; к тому же
 * «кто выиграл» и «кто взял Inspire» -- это один и тот же вопрос про один и
 * тот же вечер, а не два события.
 *
 * Номера альянсов здесь нет намеренно. Место в награде кодирует кресло --
 * капитан, первый выбранный, -- а посевной номер альянса знает только FIRST
 * и только по ключу, отдельным запросом на турнир. Двадцать таких запросов
 * ради одной цифры в заголовке лента себе позволить не может, а выдумывать
 * её нельзя.
 */
export interface FeedRecap {
  /** Альянс-победитель, капитан первым. */
  winners: FeedTeam[];
  finalists: FeedTeam[];
  /** Высшая награда FTC, когда она в данных есть. */
  inspire: FeedTeam | null;
  /** Остальные судейские награды, с названием в роли. */
  judged: FeedTeam[];
  /** Сколько команд играло. */
  teamCount: number | null;
}

export interface FeedItem {
  /** Устойчивый ключ: одна и та же новость получает его в любом запуске. */
  id: string;
  kind: FeedKind;
  bucket: FeedBucket;
  /** Дата события. Для будущего -- дата начала турнира. */
  at: string;
  /**
   * Чем важнее запись, тем выше она внутри своего дня. Порядок внутри полосы
   * решают дата и вес, а не случай.
   */
  weight: number;
  event: FeedEvent | null;
  country: string | null;
  teams: FeedTeam[];
  /** Главное число записи: счёт, прирост, место. */
  value: number | null;
  /** Что было до: прежний рекорд, прежний лидер. */
  previous: number | null;
  /** Название награды, региона -- то, что подставляется во фразу. */
  detail: string | null;
  /** Куда ведёт запись. Всегда внутрь сайта. */
  href: string | null;
  /**
   * Итоги турнира -- только у записи вида `eventRecap`.
   *
   * Необязательное поле, а не `| null` у всех: его имеет один вид записи из
   * десяти, и `recap: null` в девяти конструкторах -- это шум, который ничего
   * не проверяет.
   */
  recap?: FeedRecap;
}

export interface FeedPage {
  items: FeedItem[];
  /** Сколько записей каждого вида прошло фильтры -- для вкладок. */
  counts: Record<FeedBucket | 'all', number>;
  /** Страны, встречающиеся в ленте, для фильтра. */
  countries: string[];
  /** Когда лента собрана. */
  generatedAt: string;
  /** Когда снят слепок, с которым сравнивали. Null -- слепка нет. */
  snapshotAt: string | null;
  /** Данные провайдера получить не удалось: лента неполная, и это видно. */
  stale: boolean;
}

export interface FeedFilters {
  country?: string;
  bucket?: FeedBucket | 'all';
  kind?: FeedKind | 'all';
}

/**
 * Сколько кончившихся турниров разбирать на награды.
 *
 * Награды приходят отдельным запросом на турнир, пусть и одним пакетом, и
 * каждый несёт список команд. Двадцать -- это примерно две недели мировых
 * турниров в разгар сезона и один запрос весом в несколько сотен килобайт.
 * Больше не нужно: лента про сейчас, а не про архив.
 */
const AWARD_EVENTS = 20;

/** Сколько дней назад считается «недавно». */
const RECENT_DAYS = 21;

/** Сколько дней вперёд попадает в «дальше». */
const HORIZON_DAYS = 14;

// ---------------------------------------------------------------------------
// Награды кончившихся турниров
// ---------------------------------------------------------------------------

interface RawAward {
  teamNumber: number | null;
  type: string;
  placement: number;
  personName: string | null;
}

interface EventDetail {
  code: string;
  name: string;
  type: string | null;
  start: string | null;
  end: string | null;
  city: string | null;
  country: string | null;
  awards: RawAward[];
  teams: Map<number, { name: string | null; country: string | null }>;
}

/**
 * Награды и состав сразу для нескольких турниров.
 *
 * Один запрос с псевдонимами вместо двадцати: `eventByCode` принимает код
 * переменной, поэтому код турнира не попадает в текст запроса -- подставлять
 * его туда строкой значило бы пускать внешнее значение в синтаксис.
 */
async function loadEventDetails(season: number, codes: string[]): Promise<EventDetail[]> {
  if (codes.length === 0) return [];

  const args = codes.map((_, index) => `$c${index}: String!`).join(', ');
  const fields = codes
    .map(
      (_, index) => `e${index}: eventByCode(season: $season, code: $c${index}) {
        code name start end type
        location { city country }
        awards { teamNumber type placement personName }
        teams { teamNumber team { name location { country } } }
      }`,
    )
    .join('\n      ');

  const query = `query FeedEvents($season: Int!, ${args}) {\n      ${fields}\n    }`;
  const variables: Record<string, unknown> = { season };
  codes.forEach((code, index) => {
    variables[`c${index}`] = code;
  });

  try {
    const response = await fetch(config.ftcScout.graphqlUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ query, variables }),
      cache: 'no-store',
    } as RequestInit);

    if (!response.ok) return [];

    type RawEvent = {
      code: string;
      name: string;
      start: string | null;
      end: string | null;
      type: string | null;
      location?: { city: string | null; country: string | null } | null;
      awards?: RawAward[] | null;
      teams?: {
        teamNumber: number;
        team?: { name?: string | null; location?: { country?: string | null } | null } | null;
      }[] | null;
    };

    const json = (await response.json()) as { data?: Record<string, RawEvent | null> };
    if (!json.data) return [];

    const details: EventDetail[] = [];
    for (let index = 0; index < codes.length; index += 1) {
      const raw = json.data[`e${index}`];
      if (!raw) continue;

      const teams = new Map<number, { name: string | null; country: string | null }>();
      for (const row of raw.teams ?? []) {
        teams.set(row.teamNumber, {
          name: row.team?.name ?? null,
          country: row.team?.location?.country ?? null,
        });
      }

      details.push({
        code: raw.code,
        name: raw.name,
        type: raw.type,
        start: raw.start,
        end: raw.end,
        city: raw.location?.city ?? null,
        country: raw.location?.country ?? null,
        awards: (raw.awards ?? []).filter((award) => typeof award.teamNumber === 'number'),
        teams,
      });
    }

    return details;
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// Сборка записей
// ---------------------------------------------------------------------------

function toFeedEvent(detail: EventDetail): FeedEvent {
  return {
    code: detail.code,
    name: detail.name,
    type: detail.type,
    start: detail.start,
    end: detail.end,
    city: detail.city,
    country: detail.country,
  };
}

function fromLandingEvent(event: LandingEvent): FeedEvent {
  const [city, country] = (event.place ?? '').split(',').map((part) => part.trim());
  return {
    code: event.code,
    name: event.name,
    type: null,
    start: event.start,
    end: event.end,
    city: city || null,
    country: event.country ?? country ?? null,
  };
}

function eventHref(season: number, code: string, tab?: string): string {
  return `/${season}/events/${code}${tab ? `?tab=${tab}` : ''}`;
}

/** Команда с ролью, собранная из состава турнира. */
function teamRef(detail: EventDetail, number: number, role: string | null): FeedTeam {
  const known = detail.teams.get(number);
  return { number, name: known?.name ?? null, country: known?.country ?? null, role };
}

/**
 * Итоги одного кончившегося турнира -- одной записью.
 *
 * Победитель и финалист приходят наградами «Winner» и «Finalist», где место
 * кодирует кресло в альянсе: первое -- капитан. Поэтому капитан не выводится
 * из сетки плей-офф, а читается прямо из официальной записи.
 *
 * Запись появляется и у турнира, с которого наград ещё не пришло: судейские
 * результаты публикуют не сразу, а турнир прошёл -- и это уже новость. Тогда
 * карточка говорит ровно то, что известно, и ведёт за остальным на страницу
 * турнира.
 */
function recapItem(season: number, detail: EventDetail): FeedItem | null {
  const at = detail.end ?? detail.start;
  if (!at) return null;

  /** Команды одной альянсной награды, капитан первым. */
  const alliance = (want: 'W' | 'F'): FeedTeam[] =>
    detail.awards
      .filter((award) => allianceRole(award.type, award.placement)?.code.startsWith(want))
      .sort((a, b) => a.placement - b.placement)
      .map((award) =>
        teamRef(detail, award.teamNumber as number, allianceRole(award.type, award.placement)?.code ?? null),
      );

  const winners = alliance('W');
  const finalists = alliance('F');

  const inspireAward =
    detail.awards.find((award) => isMajor(award.type, award.placement) && !allianceRole(award.type, award.placement)) ??
    null;

  /**
   * Остальные судейские награды.
   *
   * Персональные пропущены: Dean's List и Compass вручают человеку, и в
   * карточке, где все остальные строки -- команды, фамилия судьи читается как
   * ошибка. Они есть на странице турнира, куда карточка и ведёт.
   */
  const judged = detail.awards
    .filter((award) => {
      if (allianceRole(award.type, award.placement)) return false;
      if (inspireAward && award === inspireAward) return false;
      if (award.personName) return false;
      return true;
    })
    .sort((a, b) => a.placement - b.placement)
    .map((award) => {
      const place = placementLabel(award.type, award.placement);
      return teamRef(
        detail,
        award.teamNumber as number,
        `${awardMeta(award.type).label}${place ? ` ${place}` : ''}`,
      );
    });

  /**
   * Вес растёт с тем, сколько про турнир известно.
   *
   * Турнир с победителем -- законченная история и стоит выше турнира, про
   * который пока известно только, что он был. Без этого в день, когда
   * закрылись десять турниров, сверху оказывались те из них, по которым
   * судейство ещё не опубликовали.
   */
  /**
   * Турнир, про который ещё ничего не известно, в ленту не идёт.
   *
   * Результаты публикуются раньше судейства, и между этими двумя моментами
   * запись выглядела так: «Итоги турнира» -- и под ними строка о том, что
   * наград в данных пока нет. Это не новость, а место, занятое под новость,
   * которой ещё не случилось. Турнир вернётся в ленту сам, как только у него
   * появится победитель или хоть одна награда.
   */
  if (winners.length === 0 && finalists.length === 0 && !inspireAward && judged.length === 0) return null;

  const weight = winners.length > 0 ? 90 : inspireAward ? 70 : judged.length > 0 ? 60 : 40;

  return {
    id: `${detail.code}:recap`,
    kind: 'eventRecap',
    bucket: 'past',
    at,
    weight,
    event: toFeedEvent(detail),
    country: detail.country,
    // `teams` остаётся общим списком участников записи -- по нему работает
    // поиск и всё, что не знает про итоги турнира.
    teams: [...winners, ...finalists],
    value: detail.teams.size || null,
    previous: null,
    detail: null,
    href: eventHref(season, detail.code, winners.length > 0 ? 'bracket' : undefined),
    recap: {
      winners,
      finalists,
      inspire: inspireAward ? teamRef(detail, inspireAward.teamNumber as number, null) : null,
      judged,
      teamCount: detail.teams.size || null,
    },
  };
}

/** Рекорды сезона: побитые -- из дельты, стоящие -- из текущего состояния. */
function recordItems(season: number, records: LandingRecord[], delta: PulseDelta): FeedItem[] {
  const items: FeedItem[] = [];
  const broken = new Map(delta.records.map((change) => [change.key, change]));

  for (const record of records) {
    const change = broken.get(record.key);
    const at = record.date;
    if (!at) continue;

    items.push({
      id: `record:${record.key}:${record.eventCode}:${record.value}`,
      kind: change ? 'recordBroken' : 'recordStanding',
      bucket: 'past',
      at,
      // Побитый рекорд -- самая крупная новость сезона; стоящий остаётся
      // справкой и не должен лежать выше результатов этой недели.
      weight: change ? 100 : 30,
      event: {
        code: record.eventCode,
        name: record.eventName ?? record.eventCode,
        type: null,
        start: record.date,
        end: record.date,
        city: null,
        country: record.teams[0]?.country ?? null,
      },
      country: record.teams[0]?.country ?? null,
      teams: record.teams.map((team) => ({
        number: team.number,
        name: team.name,
        country: team.country,
        role: null,
      })),
      value: record.value,
      previous: change?.previous.value ?? null,
      detail: record.key,
      href: `/${season}/records`,
    });
  }

  return items;
}

/** Лучшие матчи сезона, случившиеся недавно. */
function topScoreItems(season: number, featured: LandingRecord[], floor: string): FeedItem[] {
  return featured
    .filter((record) => record.date !== null && record.date >= floor)
    .slice(0, 4)
    .map((record) => ({
      id: `topScore:${record.eventCode}:${record.matchNumber}:${record.value}`,
      kind: 'topScore' as const,
      bucket: 'past' as const,
      at: record.date as string,
      weight: 60,
      event: {
        code: record.eventCode,
        name: record.eventName ?? record.eventCode,
        type: null,
        start: record.date,
        end: record.date,
        city: null,
        country: record.teams[0]?.country ?? null,
      },
      country: record.teams[0]?.country ?? null,
      teams: record.teams.map((team) => ({
        number: team.number,
        name: team.name,
        country: team.country,
        role: null,
      })),
      value: record.value,
      previous: record.opponentTotal,
      detail: null,
      href: eventHref(season, record.eventCode, 'matches'),
    }));
}

/**
 * Смена лидера мирового рейтинга и прирост команд -- только из дельты.
 *
 * Дата записи -- начало окна, в котором изменение заметили, а не сегодняшнее
 * число. Замеченное лежит в слепке, пока его не вытеснит следующее изменение,
 * и с датой «сегодня» смена лидера трёхнедельной давности висела бы в начале
 * ленты как свежая новость. Устаревшие записи вызывающая сторона отсекает по
 * тому же порогу, что и остальные.
 */
function trendItems(season: number, delta: PulseDelta, today: string): FeedItem[] {
  const items: FeedItem[] = [];
  /** Когда изменение заметили: конец прошлого окна. */
  const at = (delta.since ?? `${today}T00:00:00.000Z`).slice(0, 10);

  for (const change of delta.leaders) {
    items.push({
      id: `rankLeader:${change.current.teamNumber}:${at}`,
      kind: 'rankLeader',
      bucket: 'past',
      at,
      weight: 95,
      event: null,
      country: change.current.country,
      teams: [
        {
          number: change.current.teamNumber,
          name: change.current.name,
          country: change.current.country,
          role: null,
        },
        ...(change.previous
          ? [
              {
                number: change.previous.teamNumber,
                name: change.previous.name,
                country: change.previous.country,
                role: 'previous',
              },
            ]
          : []),
      ],
      value: change.current.npOpr,
      previous: change.previous?.npOpr ?? null,
      detail: null,
      href: `/${season}/teams`,
    });
  }

  /**
   * Рост региона -- три самых быстрых, не все.
   *
   * Между слепками прибавляют десятки регионов по одной-две команды, и список
   * целиком -- это не новость, а шум. Три крупнейших прироста -- новость.
   */
  for (const row of delta.regionGrowth.slice(0, 3)) {
    items.push({
      id: `regionGrowth:${row.region}:${at}`,
      kind: 'regionGrowth',
      bucket: 'past',
      at,
      weight: 45,
      event: null,
      country: null,
      teams: [],
      value: row.to,
      previous: row.from,
      detail: regionName(row.region),
      href: `/${season}/teams?region=${row.region}`,
    });
  }

  if (delta.teamGrowth !== null && delta.teamGrowth > 0) {
    items.push({
      id: `teamGrowth:${at}`,
      kind: 'teamGrowth',
      bucket: 'past',
      at,
      weight: 35,
      event: null,
      country: null,
      teams: [],
      value: delta.teamGrowth,
      previous: null,
      detail: null,
      href: `/${season}/teams`,
    });
  }

  return items;
}

function shiftDays(from: Date, days: number): string {
  const date = new Date(from);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Порядок ленты.
 *
 * Полоса важнее даты: то, что идёт прямо сейчас, стоит выше того, что было
 * вчера, а будущее -- ниже прошлого. Внутри «сейчас» и «было» -- новое сверху;
 * внутри «будет» -- ближайшее сверху, потому что «дальше» читают вперёд, а не
 * назад. Даты равны -- решает вес.
 */
const BUCKET_ORDER: Record<FeedBucket, number> = { live: 0, past: 1, future: 2 };

function compareItems(a: FeedItem, b: FeedItem): number {
  const bucket = BUCKET_ORDER[a.bucket] - BUCKET_ORDER[b.bucket];
  if (bucket !== 0) return bucket;

  const byDate = a.bucket === 'future' ? a.at.localeCompare(b.at) : b.at.localeCompare(a.at);
  if (byDate !== 0) return byDate;

  return b.weight - a.weight || a.id.localeCompare(b.id);
}

// ---------------------------------------------------------------------------
// Точка входа
// ---------------------------------------------------------------------------

/**
 * Собрать ленту сезона.
 *
 * Кэшируется целиком на живое окно: лента складывается из полутора десятков
 * запросов, и собирать её на каждый заход не нужно -- она меняется не чаще,
 * чем приходят результаты.
 */
export async function getFeed(season: number, now = new Date()): Promise<FeedPage> {
  return cached(
    `feed:${season}`,
    config.ttl.live,
    async () => {
      const today = now.toISOString().slice(0, 10);
      const floor = shiftDays(now, -RECENT_DAYS);
      const horizon = shiftDays(now, HORIZON_DAYS);

      const [overview, snapshot] = await Promise.all([
        getLandingOverview(season),
        readSnapshot(season).catch(() => null as PulseSnapshot | null),
      ]);

      /**
       * Откуда берётся «что изменилось».
       *
       * Два разных источника, и это не небрежность.
       *
       * Рекорды сравниваются прямо здесь: текущее состояние против слепка.
       * Рекорд -- величина, которая стоит, пока её не побьют, поэтому разница
       * видна в любой момент и остаётся видна, пока не снимут новый слепок.
       *
       * Смена лидера и прирост команд так не сравниваются: это события, а не
       * состояния. Сравнив сегодняшний рейтинг с сегодняшним слепком, смену
       * лидера уже не увидишь -- слепок к этому времени описывает то же
       * самое. Их замечает фоновая задача, у которой на руках оба слепка, и
       * кладёт замеченное в слепок (`observed`). Лента их оттуда читает.
       *
       * Пересчитывать их здесь значило бы гонять самый дорогой запрос сезона
       * -- сто двадцать восемь счётчиков по регионам -- на каждый заход, и
       * всё равно получать пустой ответ.
       */
      const freshRecords = overview.records.map((record) => ({
        key: record.key,
        value: record.value,
        teams: record.teams.map((team) => team.number),
        eventCode: record.eventCode,
        eventName: record.eventName,
        country: record.teams[0]?.country ?? null,
        date: record.date,
      }));

      const recordDelta = snapshot
        ? diffSnapshots(snapshot, { ...snapshot, takenAt: now.toISOString(), records: freshRecords })
        : null;

      const delta: PulseDelta = {
        since: snapshot?.takenAt ?? null,
        records: recordDelta?.records ?? [],
        leaders: snapshot?.observed?.leaders ?? [],
        regionGrowth: snapshot?.observed?.regionGrowth ?? [],
        teamGrowth: snapshot?.observed?.teamGrowth ?? null,
        finishedEvents: [],
      };

      /**
       * Какие турниры разбирать на награды: кончившиеся за последние три
       * недели, свежие первыми. `recentEvents` уже отсортирован от нового к
       * старому и ограничен окном вокруг сегодня.
       */
      const recentCodes = overview.recentEvents
        .filter((event) => (event.end ?? event.start ?? '') >= floor)
        .slice(0, AWARD_EVENTS)
        .map((event) => event.code);

      const details = await loadEventDetails(season, recentCodes);

      const items: FeedItem[] = [];

      // 1 -- то, что идёт прямо сейчас.
      for (const event of overview.liveEvents) {
        items.push({
          id: `live:${event.code}`,
          kind: 'eventLive',
          bucket: 'live',
          at: event.start ?? today,
          weight: 100,
          event: fromLandingEvent(event),
          country: event.country,
          teams: [],
          value: null,
          previous: null,
          detail: event.stream,
          href: eventHref(season, event.code),
        });
      }

      // 2 -- результаты и награды кончившихся турниров.
      for (const detail of details) {
        const recap = recapItem(season, detail);
        if (recap) items.push(recap);
      }

      // 3 -- рекорды сезона и лучшие матчи.
      items.push(...recordItems(season, overview.records, delta));
      items.push(...topScoreItems(season, overview.featured, floor));

      // 4 -- то, что видно только по разнице слепков. Замеченное давно в
      // ленту не идёт: оно лежит в слепке, пока его не вытеснит следующее
      // изменение, и через месяц это уже не новость.
      items.push(...trendItems(season, delta, today).filter((item) => item.at >= floor));

      // 5 -- что будет дальше.
      for (const event of overview.upcomingEvents) {
        if (!event.start || event.start > horizon) continue;
        items.push({
          id: `upcoming:${event.code}`,
          kind: 'upcoming',
          bucket: 'future',
          at: event.start,
          weight: 50,
          event: fromLandingEvent(event),
          country: event.country,
          teams: [],
          value: null,
          previous: null,
          detail: event.stream,
          href: eventHref(season, event.code),
        });
      }

      /**
       * Один и тот же турнир мог прийти и живым, и недавним: провайдер
       * отвечает на «что сегодня» и на «что кончилось» независимо, и в день
       * закрытия турнир попадает в оба ответа. Записи с одинаковым ключом
       * сворачиваются, первая побеждает -- а первой идёт живая.
       */
      const unique = new Map<string, FeedItem>();
      for (const item of items.sort(compareItems)) {
        if (!unique.has(item.id)) unique.set(item.id, item);
      }

      const ordered = [...unique.values()].sort(compareItems);

      const countries = [
        ...new Set(ordered.map((item) => item.country ?? item.event?.country).filter((value): value is string => !!value)),
      ].sort();

      return {
        items: ordered,
        counts: {
          all: ordered.length,
          live: ordered.filter((item) => item.bucket === 'live').length,
          past: ordered.filter((item) => item.bucket === 'past').length,
          future: ordered.filter((item) => item.bucket === 'future').length,
        },
        countries,
        generatedAt: now.toISOString(),
        snapshotAt: snapshot?.takenAt ?? null,
        stale: overview.stale,
      };
    },
    // Неполная лента держится недолго: отказ провайдера должен стоить один
    // перезаход, а не всё окно.
    (page) => (page.stale ? 15 : config.ttl.live),
  );
}

/** Отфильтрованная лента. Фильтры применяются к готовой, кэшированной. */
export function filterFeed(page: FeedPage, filters: FeedFilters): FeedItem[] {
  return page.items.filter((item) => {
    if (filters.country && (item.country ?? item.event?.country) !== filters.country) return false;
    if (filters.bucket && filters.bucket !== 'all' && item.bucket !== filters.bucket) return false;
    if (filters.kind && filters.kind !== 'all' && item.kind !== filters.kind) return false;
    return true;
  });
}
