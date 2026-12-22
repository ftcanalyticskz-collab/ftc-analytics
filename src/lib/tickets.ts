import { cached } from './cache';
import { config } from './config';
import { getEventPage, type EventPage } from './event';
import { loadSeasonEvents, type SeasonEvent } from './eventList';
import { advancePoints } from './advancePoints';
import { readAdminData } from './adminStore';
import { getOfficialAdvancement, getTeamCapacity } from './officialAdvancement';
import { eventAdvances, isChampionshipLevel, isNationalChampionshipType } from './eventTypes';
import { getRegionQuotas, getEventQuotas } from './worldsQuota';

/**
 * Билеты: кто уже занял место дальше.
 *
 * Вкладка Advance отвечает на этот вопрос по одному турниру. Здесь тот же
 * вопрос по целому региону за сезон -- «кто поедет на свой национальный» и
 * «кто поедет в Хьюстон», -- и ответ обязан совпадать с турнирным: поэтому
 * считает он тем же `advancePoints`, а не своей второй формулой.
 *
 * Квота даётся команде, а не турниру: прошедшая в сентябре в ноябре места уже
 * не занимает. Поэтому турниры обходятся по календарю, и каждый следующий
 * пропускает тех, кто прошёл раньше, -- ровно как `advancedAlready`.
 */

/** Что в адресе значит «весь мир», а не «страна не выбрана». */
export const ALL_REGIONS = 'All';

export const TICKET_STAGES = ['nationals', 'worlds'] as const;
export type TicketStage = (typeof TICKET_STAGES)[number];

export function isTicketStage(value: string | undefined): value is TicketStage {
  return !!value && (TICKET_STAGES as readonly string[]).includes(value);
}

export interface TicketRow {
  /** Место в квоте своего турнира: 1..N. */
  slot: number;
  /**
   * Команда, занявшая место, или null -- место есть, а турнир ещё не сыгран.
   *
   * Пустая строка здесь значит «ещё не разыграно», и это не то же самое, что
   * отсутствие строки: квота уже объявлена, и сколько её осталось -- половина
   * ответа страницы.
   */
  teamNumber: number | null;
  teamName: string | null;
  state: string | null;
  /** Код страны турнира: в общемировом списке регион по названию не угадать. */
  country: string | null;
  eventCode: string;
  eventName: string;
  /** Тип турнира, с которого идёт место: по нему строка и подписана. */
  eventType: string | null;
  /**
   * Сыгран турнир, идёт или ещё впереди.
   *
   * Пустое место само по себе не говорит почему: чемпионат в феврале и
   * отбор, который прошёл вчера и почему-то не прочитался, выглядят
   * одинаково. Состояние турнира и есть разница между ними.
   */
  activity: 'live' | 'upcoming' | 'completed';
  date: string | null;
  /** Очки продвижения, по которым команда взяла место. */
  points: number | null;
  /** OPR команды на этом турнире -- не сезонный, вопрос именно про этот результат. */
  opr: number | null;
  /** Название судейской награды, если она тут и привела к месту -- `null`, когда его не было. */
  award: string | null;
  /**
   * Квота этого турнира -- догадка (четыре места), а не число из отчёта FIRST.
   *
   * Раньше это был один флаг на всю страницу: «где-то в списке есть догадка»,
   * без адреса. На общемировой странице это значило, что Австралия с её
   * настоящими шестью местами показывала то же предупреждение, что и турнир,
   * для которого отчёта и правда нет -- неотличимо. Теперь пометка стоит на
   * том турнире, чья квота и правда угадана.
   */
  assumed: boolean;
}

export interface TicketTable {
  stage: TicketStage;
  rows: TicketRow[];
  /**
   * Всего мест на этом этапе в выбранной области.
   *
   * На national-этапе это max(реально распределённых по очкам, Team Capacity
   * с официальной страницы чемпионата) -- организаторы считают площадку по
   * вместимости, а не только по формуле отбора, и это число может быть
   * больше того, что показывает список ниже.
   */
  slots: number;
  /** Сколько из них уже заняты. */
  secured: number;
  /**
   * Опубликованная FIRST квота региона на Хьюстон.
   *
   * Только для `worlds` и только там, где отчёт FIRST её называет: у страны
   * без отчёта числа нет, и выдумывать его нельзя.
   */
  houston: number | null;
  /** Квоту какого-то из турниров пришлось взять по умолчанию, а не из отчёта. */
  assumed: boolean;
}

/** Квота по умолчанию -- столько мест у отбора, когда больше взять неоткуда. */
const DEFAULT_SLOTS = 4;

/**
 * Сколько мест раздаёт турнир.
 *
 * Порядок тот же, что на странице турнира: сперва официальный отчёт FIRST,
 * потом заданное вручную, и только потом общее умолчание. Последнее честно
 * помечается: четыре -- это догадка, а не число FIRST.
 */
async function slotsOf(
  season: number,
  event: SeasonEvent,
  admin: Record<string, { slots?: number | null }>,
): Promise<{ slots: number; alreadyAdvanced: Set<number>; assumed: boolean }> {
  const official = await getOfficialAdvancement(season, event.code).catch(() => null);
  if (official) return { slots: official.slots, alreadyAdvanced: official.alreadyAdvanced, assumed: false };

  const own = admin[event.code.toUpperCase()]?.slots;
  if (typeof own === 'number') return { slots: own, alreadyAdvanced: new Set(), assumed: false };

  return { slots: DEFAULT_SLOTS, alreadyAdvanced: new Set(), assumed: true };
}

/**
 * Пройти турниры по календарю и раздать их места.
 *
 * `quotaOf` позволяет этапу назначить свою квоту: у отбора это его
 * собственный отчёт, у чемпионата -- квота региона на Хьюстон, которую сам
 * турнир о себе не публикует.
 */
async function walk(
  season: number,
  events: SeasonEvent[],
  quotaOf: (event: SeasonEvent, fromReport: number) => number | null,
  admin: { events: Record<string, { slots?: number | null }> },
  /** Другие дивизионы того же турнира -- их очки продвижения входят в тот же пул мест. */
  mergeWith: Map<string, SeasonEvent[]> = new Map(),
  /** Родитель дивизиона -- для заголовка строки, если он есть. */
  parentOf: Map<string, SeasonEvent> = new Map(),
): Promise<{ rows: TicketRow[]; assumed: boolean }> {
  const ordered = [...events].sort(
    (a, b) => (a.start ?? '').localeCompare(b.start ?? '') || a.code.localeCompare(b.code),
  );

  /**
   * Чтение -- разом, раздача мест -- по календарю.
   *
   * Раздать места можно только по порядку: кто прошёл в сентябре, в ноябре
   * места не занимает. А вот прочитать отчёты и страницы турниров можно
   * сразу все -- они друг от друга не зависят. Пока это был один цикл с
   * `await` внутри, пятнадцать турниров Казахстана читались по очереди, и
   * страница собиралась пятнадцать секунд вместо полутора.
   */
  const [reports, pages, siblingPages, parentPages] = await Promise.all([
    Promise.all(ordered.map((event) => slotsOf(season, event, admin.events))),
    Promise.all(
      ordered.map((event) =>
        event.activity === 'completed' ? getEventPage(season, event.code).catch(() => null) : null,
      ),
    ),
    Promise.all(
      ordered.map((event) => {
        const siblings = event.activity === 'completed' ? (mergeWith.get(event.code) ?? []) : [];
        return Promise.all(siblings.map((sibling) => getEventPage(season, sibling.code).catch(() => null))).then(
          (list) => list.filter((p): p is EventPage => p !== null),
        );
      }),
    ),
    /**
     * Родитель читается ради одних наград.
     *
     * Результатов у него нет -- они лежат по дивизионам, и потому в счёт
     * очков он не идёт. Но Inspire и Winning Alliance FIRST вешает на
     * чемпионат целиком: у `USMINWCMP` их 38, у обоих его дивизионов ноль.
     * Пока сюда смотрел только выбранный дивизион, Мичиган уезжал в Хьюстон
     * без единой награды в строке, хотя выиграл их все.
     */
    Promise.all(
      ordered.map((event) => {
        const parent = parentOf.get(event.code);
        if (!parent || parent.code === event.code || event.activity !== 'completed') return null;
        return getEventPage(season, parent.code).catch(() => null);
      }),
    ),
  ]);

  const rows: TicketRow[] = [];
  /** Кто уже взял место: второй раз он его не занимает. */
  const taken = new Set<number>();
  let assumed = false;

  for (const [index, event] of ordered.entries()) {
    const report = reports[index];
    const slots = quotaOf(event, report.slots);
    if (slots === null || slots <= 0) continue;
    // Догадка помечается только когда она и пошла в дело: на этапе, где
    // квоту назвал отчёт FIRST по региону, умолчание турнира ни при чём.
    const eventAssumed = report.assumed && slots === report.slots;
    if (eventAssumed) assumed = true;

    // Заголовок строки -- от родителя, если дивизион не один: «Marie Curie
    // Division» было бы неверно для места, занятого командой из «Woodie
    // Flowers» в том же пуле очков.
    const label = parentOf.get(event.code) ?? event;
    const base = {
      state: event.state,
      eventCode: label.code,
      eventName: label.name,
      eventType: event.type,
      country: event.country,
      activity: event.activity,
      date: event.start,
      assumed: eventAssumed,
    };

    /**
     * Турнир ещё не доигран -- места объявлены, но пусты.
     *
     * Так же их показывает официальный отчёт до турнира, и так же о них
     * думают команды: место существует с того дня, как его объявили.
     */
    if (event.activity !== 'completed') {
      for (let slot = 1; slot <= slots; slot += 1) {
        rows.push({ ...base, slot, teamNumber: null, teamName: null, points: null, opr: null, award: null });
      }
      continue;
    }

    const page = pages[index];
    if (!page) {
      for (let slot = 1; slot <= slots; slot += 1) {
        rows.push({ ...base, slot, teamNumber: null, teamName: null, points: null, opr: null, award: null });
      }
      continue;
    }

    // Дивизионы одного турнира (Marie Curie, Woodie Flowers -- каждый свои
    // 36 команд) делят один пул мест, но процентиль квалификации в
    // `advancePoints` берётся от поля именно своего дивизиона: смешать их
    // ранги перед расчётом значило бы путать чужой размер выборки. Поэтому
    // очки считаются по каждому дивизиону отдельно, а сливаются уже готовые
    // суммы -- по тому же правилу разрешения ничьих, что и внутри `advancePoints`.
    const allPages = [page, ...siblingPages[index]];
    const names = new Map(allPages.flatMap((p) => p.teams.map((team) => [team.teamNumber, team.name] as const)));
    const oprs = new Map(allPages.flatMap((p) => p.teams.map((team) => [team.teamNumber, team.opr] as const)));
    const avgOf = new Map(
      allPages.flatMap((p) => p.teams.map((team) => [team.teamNumber, team.avgScore ?? null] as const)),
    );
    /** Несколько наград одной команде -- через запятую, человеку без команды -- мимо. */
    const awardsByTeam = new Map<number, string[]>();
    for (const p of [...allPages, parentPages[index]]) {
      if (!p) continue;
      for (const award of p.awards) {
        if (typeof award.teamNumber !== 'number' || award.person) continue;
        const list = awardsByTeam.get(award.teamNumber);
        if (list) list.push(award.name);
        else awardsByTeam.set(award.teamNumber, [award.name]);
      }
    }
    const points = allPages
      .flatMap((p) =>
        advancePoints({
          awards: p.awards,
          alliances: p.alliances,
          matches: p.matches,
          ranking: p.teams.map((team) => ({
            teamNumber: team.teamNumber,
            rank: team.rank ?? null,
            avgScore: team.avgScore ?? null,
          })),
        }),
      )
      .sort(
        (a, b) =>
          b.total - a.total ||
          b.award - a.award ||
          b.playoff - a.playoff ||
          (b.alliance ?? 0) - (a.alliance ?? 0) ||
          b.qual - a.qual ||
          (avgOf.get(b.teamNumber) ?? 0) - (avgOf.get(a.teamNumber) ?? 0) ||
          a.teamNumber - b.teamNumber,
      );

    let slot = 0;
    for (const row of points) {
      if (slot >= slots) break;
      if (taken.has(row.teamNumber) || report.alreadyAdvanced.has(row.teamNumber)) continue;
      taken.add(row.teamNumber);
      slot += 1;
      rows.push({
        ...base,
        slot,
        teamNumber: row.teamNumber,
        teamName: names.get(row.teamNumber) ?? null,
        points: row.total,
        opr: oprs.get(row.teamNumber) ?? null,
        award: awardsByTeam.get(row.teamNumber)?.join(', ') ?? null,
      });
    }

    // Мест больше, чем команд, которым их можно отдать: остаток так и
    // остаётся незанятым, и прятать его нельзя -- он часть квоты.
    for (let rest = slot + 1; rest <= slots; rest += 1) {
      rows.push({ ...base, slot: rest, teamNumber: null, teamName: null, points: null, opr: null, award: null });
    }
  }

  return { rows, assumed };
}

/**
 * Какие турниры кормят этап.
 *
 * На национальный ведут отборы и турниры лиг; в Хьюстон -- сам чемпионат
 * региона. Мировой чемпионат в обоих списках лишний: он никуда не ведёт.
 */
function eventsOfStage(
  all: SeasonEvent[],
  stage: TicketStage,
  admin: { events: Record<string, { slots?: number | null }> },
): { events: SeasonEvent[]; parentOf: Map<string, SeasonEvent>; mergeWith: Map<string, SeasonEvent[]> } {
  const matching = all.filter((event) => {
    /**
     * FIRST сам решает, какой турнир отборочный -- но там, где организаторы
     * знают лучше (места реально были, просто FIRST турнир не пометил как
     * отборочный), ручная квота на этот конкретный турнир включает его
     * вручную: тот же override, что и у «мест на турнир» в остальном сайте,
     * не отдельный список кодов.
     */
    if (admin.events[event.code.toUpperCase()]?.slots != null) return true;
    if (!eventAdvances(event.type)) return false;
    return stage === 'worlds' ? isChampionshipLevel(event.type) : !isChampionshipLevel(event.type);
  });

  if (stage !== 'worlds') return { events: matching, parentOf: new Map(), mergeWith: new Map() };

  /**
   * Дивизионы одного чемпионата, каждый со своим кодом (CMP, CMPMC, CMPWF),
   * размножили бы квоту на регион на столько же, если взять их все -- берётся
   * один. Но регион для FIRST -- не всегда один турнир: Мичиган раздаёт места
   * сразу двумя, NW и SE, каждым со своей квотой в её собственном отчёте, и
   * Premier Events вовсе делят между собой один и тот же служебный код
   * региона "FPE", не будучи друг другу дивизионами вообще. Дедуп по одному
   * региону стирал их всех, кроме последнего по дате -- отсюда билеты,
   * которых на сайте не было, хотя команда их выиграла.
   *
   * Поэтому группа -- не регион, а турнир: название дивизиона всегда
   * продолжает название своего турнира («Michigan - FiM Championship NW -
   * Marie Curie Division»), и родителя по нему можно найти без региона.
   */
  const baseName = (event: SeasonEvent) => event.name.replace(/ - [^-]+ Division$/, '');
  /** Родитель, а не дивизион: у него одного есть код в отчёте о квоте, и ни одного результата своего -- финал между дивизионами, в котором у команд нет общей квалификации, чтобы их ранжировать. */
  const isDivision = (event: SeasonEvent) => event.name !== baseName(event);

  const groups = new Map<string, SeasonEvent[]>();
  for (const event of matching) {
    const key = `${event.region ?? ''}::${baseName(event)}`;
    const group = groups.get(key);
    if (group) group.push(event);
    else groups.set(key, [event]);
  }

  const events: SeasonEvent[] = [];
  const parentOf = new Map<string, SeasonEvent>();
  const mergeWith = new Map<string, SeasonEvent[]>();
  for (const group of groups.values()) {
    const parent = group.find((event) => !isDivision(event));
    const divisions = group.filter(isDivision).sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''));
    const picked = divisions[0] ?? parent ?? group[0];
    events.push(picked);
    if (parent) parentOf.set(picked.code, parent);
    // Все дивизионы, кроме уже выбранного, делят с ним один пул мест --
    // их очки продвижения сливаются в `walk()`, а не теряются.
    const others = divisions.slice(1);
    if (others.length > 0) mergeWith.set(picked.code, others);
  }
  return { events, parentOf, mergeWith };
}

export async function getTickets(
  season: number,
  region: string,
  stage: TicketStage,
): Promise<TicketTable> {
  return cached(`tickets:${season}:${region}:${stage}`, config.ttl.static, async () => {
    const all = await loadSeasonEvents(season);
    /**
     * `All` -- это весь мир, а не «ничего не выбрано».
     *
     * Вопрос «кто уже взял билет в Хьюстон» задают про мир целиком, и
     * страну для него знать не надо: чемпионаты идут по всему календарю, у
     * каждого региона свой. Для национального этапа мира нет -- туда ведут
     * отборы, и их тысячи.
     */
    const admin = await readAdminData().catch(() => ({ events: {} as Record<string, { slots?: number | null }> }));
    const worldWide = region === ALL_REGIONS && stage === 'worlds';
    const inRegion = worldWide ? all : all.filter((event) => event.region === region);
    const { events, parentOf, mergeWith } = eventsOfStage(inRegion, stage, admin);

    const [quotas, eventQuotas] =
      stage === 'worlds'
        ? await Promise.all([getRegionQuotas(season).catch(() => null), getEventQuotas(season).catch(() => null)])
        : [null, null];
    const houston = worldWide ? null : (quotas?.get(region)?.houston ?? null);

    /**
     * У чемпионата своего отчёта обычно нет -- квота региона на Хьюстон
     * публикуется одним списком на сезон, и она же здесь и действует.
     * Там, где у чемпионата отчёт есть, он точнее: он уже учитывает
     * дивизионы.
     *
     * Но там, где регион раздаёт места сразу двумя турнирами (Мичиган -- NW
     * и SE), у регионального числа своя квота уже сложена из обоих, и отдать
     * её целиком каждому -- удвоить. У такого турнира отчёт называет его
     * собственное число по коду, и оно здесь в приоритете перед региональным.
     */
    const quotaOf = (event: SeasonEvent, fromReport: number): number | null => {
      if (stage !== 'worlds') return fromReport;
      // Дивизион ранжирует, но квоту публикуют на код его родителя.
      const quotaCode = parentOf.get(event.code)?.code ?? event.code;
      const perEvent = eventQuotas?.get(quotaCode)?.houston;
      if (perEvent != null) return perEvent;
      const own = event.region ? quotas?.get(event.region)?.houston : undefined;
      if (own != null) return own;
      if (houston !== null) return houston;
      return fromReport;
    };

    const { rows, assumed } = await walk(season, events, quotaOf, admin, mergeWith, parentOf);

    let slots = rows.length;
    if (stage === 'nationals' && region !== ALL_REGIONS) {
      const championship = all
        .filter((event) => event.region === region && isNationalChampionshipType(event.type))
        .sort((a, b) => (b.start ?? '').localeCompare(a.start ?? ''))[0];
      const capacity = championship ? await getTeamCapacity(season, championship.code).catch(() => null) : null;
      if (capacity && capacity > slots) slots = capacity;
    }

    return {
      stage,
      rows,
      slots,
      secured: rows.filter((row) => row.teamNumber !== null).length,
      houston: stage === 'worlds' ? houston : null,
      assumed,
    } satisfies TicketTable;
  });
}
