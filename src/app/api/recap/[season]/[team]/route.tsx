import { ImageResponse } from 'next/og';
import { getSeasonRecap } from '@/lib/seasonRecap';
import { seasonLabel } from '@/lib/seasons';
import { recapFonts, teamAvatar } from '@/lib/recapAssets';
import { getRegionStanding } from '@/lib/regionRank';
import { countryCode } from '@/lib/flags';
import { siteHost } from '@/lib/site';

/**
 * Итоги сезона картинкой, готовой к публикации.
 *
 * На сайте эти же цифры уже есть, но их нельзя переслать в чат команды или
 * положить в сторис -- скриншот страницы для этого не годится: он несёт
 * интерфейс, а не результат.
 *
 * Карточка светлая, а не в цветах сайта. Тёмная выглядела хорошо на самом
 * сайте и плохо везде, куда её несут: в ленте, в переписке, распечатанной на
 * стенд. Светлая читается и там, и там, и это вся причина.
 *
 * Числа стоят в сетке «показатель × где он посчитан»: само по себе npOPR 68
 * ничего не говорит, а «68, это #130 в мире и #1 в области» -- говорит. Так
 * устроена и страница команды, и расхождения между ними быть не может: обе
 * считают из одного источника.
 *
 * 1080x1350 -- портрет 4:5, самый высокий кадр, который Instagram показывает
 * без обрезки.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const W = 1080;
const H = 1350;

const PAPER = '#eef2f7';
const CARD = '#ffffff';
const LINE = '#dde4ec';
const INK = '#11161d';
const MUTED = '#5b6676';
const FAINT = '#8b97a6';
const RED = '#d81e2c';
const TEAL = '#0d7490';
const GREEN = '#15803d';

function num(value: number | null | undefined, digits = 0): string {
  return value === null || value === undefined ? '--' : value.toFixed(digits);
}

function rank(value: number | null | undefined): string {
  return value === null || value === undefined ? '--' : `#${value}`;
}

/** Доля поля, которую команда обошла: ранг из общего числа, в процентах. */
function share(rankValue: number | null, total: number | null): string {
  if (!rankValue || !total) return '';
  return `${((rankValue / total) * 100).toFixed(1)}%`;
}

function compact(value: number | null | undefined): string {
  if (value === null || value === undefined) return '--';
  return value >= 1000 ? `${(value / 1000).toFixed(1)}k` : String(value);
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string; team: string }> },
) {
  const { season: seasonParam, team: teamParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  const teamNumber = Number.parseInt(teamParam, 10);

  if (!Number.isInteger(season) || !Number.isInteger(teamNumber)) {
    return new Response('Bad request', { status: 400 });
  }

  const [fonts, recap, avatar] = await Promise.all([
    recapFonts(),
    getSeasonRecap(teamNumber, season),
    teamAvatar(teamNumber, new URL(request.url).origin),
  ]);

  if (!recap || !recap.competed) {
    return new Response('No season to recap', { status: 404 });
  }

  const stats = recap.stats;
  const scopes = stats?.scopes;

  /**
   * Место в области запрашивается отдельно.
   *
   * В `stats` его нет: провайдер публикует только мировой ранг, а страновой
   * и областной страница команды считает сама по региональным таблицам.
   * Карточка обязана показывать то же самое, иначе она расходится со
   * страницей, с которой её открыли.
   */
  const iso = countryCode(recap.country);
  const countryRegion = iso === 'US' ? 'UnitedStates' : iso;
  const [country, region] = await Promise.all([
    countryRegion ? getRegionStanding(season, countryRegion, teamNumber) : { rank: null, total: null },
    iso === 'US' && recap.state
      ? getRegionStanding(season, `US${recap.state.toUpperCase()}`, teamNumber)
      : countryRegion && recap.state
        ? getRegionStanding(season, countryRegion, teamNumber, recap.state)
        : { rank: null, total: null },
  ]);

  // По всем сыгранным матчам, плей-офф включительно: турнирная запись FIRST
  // считает одну квалификацию, и команда, проигравшая финал, выходила с 100%.
  const { wins, losses, ties } = recap.record;
  const played = wins + losses + ties;
  const winRate = played > 0 ? Math.round((wins / played) * 100) : null;

  /** Шкала для столбиков прогресса: самый высокий OPR сезона. */
  const peak = Math.max(1, ...recap.events.map((event) => event.opr ?? 0));

  /**
   * Колонки строятся по явным полям ранга, а не только по `scopes`.
   *
   * `scopes` заполняется не для каждого поля: у команды из Акмолинской
   * области мирового и странового среза хватает, а областного может не быть.
   * Пока колонка зависела только от него, область просто исчезала с карточки,
   * хотя её место известно и показано на сайте.
   */
  const columns = [
    {
      label: 'World',
      total: stats?.worldTotal ?? scopes?.world.total ?? null,
      place: stats?.worldRank ?? null,
      scope: scopes?.world ?? null,
    },
    {
      label: recap.country ?? 'Country',
      total: country.total ?? stats?.countryTotal ?? null,
      place: country.rank ?? stats?.countryRank ?? null,
      scope: scopes?.country ?? null,
    },
    {
      label: recap.state ?? 'Region',
      total: region.total ?? stats?.regionTotal ?? null,
      place: region.rank ?? stats?.regionRank ?? null,
      scope: scopes?.region ?? null,
    },
  ].filter((column) => column.place !== null);

  const today = new Date().toISOString().slice(0, 10);

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: 'flex',
          flexDirection: 'column',
          background: PAPER,
          padding: 34,
          fontFamily: 'PT Sans',
          color: INK,
        }}
      >
        {/* Шапка: кто это и за какой сезон. */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 22 }}>
          {avatar ? (
            <img
              src={avatar}
              width={132}
              height={132}
              style={{ width: 132, height: 132, borderRadius: 20, objectFit: 'cover', border: `1px solid ${LINE}` }}
            />
          ) : (
            <div
              style={{
                display: 'flex',
                width: 132,
                height: 132,
                borderRadius: 20,
                background: CARD,
                border: `1px solid ${LINE}`,
                alignItems: 'center',
                justifyContent: 'center',
                fontFamily: 'Anton',
                fontSize: 40,
                color: FAINT,
              }}
            >
              FTC
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 2 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
              <span style={{ fontFamily: 'Anton', fontSize: 62, color: TEAL, lineHeight: 1 }}>{teamNumber}</span>
              <span style={{ fontSize: 24, color: MUTED }}>
                {[recap.state, recap.country].filter(Boolean).join(', ')}
              </span>
            </div>
            <span style={{ fontSize: 40, fontWeight: 700, lineHeight: 1.1 }}>{recap.name ?? ''}</span>
            <span style={{ fontSize: 21, letterSpacing: 3, color: FAINT, textTransform: 'uppercase' }}>
              Season recap · {seasonLabel(season)}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <span style={{ fontFamily: 'Anton', fontSize: 30, color: INK, letterSpacing: 2 }}>FTC ANALYTICS</span>
            <span style={{ fontSize: 20, color: RED }}>{siteHost()}</span>
            <span style={{ fontSize: 18, color: FAINT }}>as of {today}</span>
          </div>
        </div>

        {/* Главная таблица: показатель и его место в каждом поле. */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            marginTop: 22,
            borderRadius: 20,
            background: CARD,
            border: `1px solid ${LINE}`,
            overflow: 'hidden',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', padding: '16px 22px', borderBottom: `1px solid ${LINE}` }}>
            <span style={{ display: 'flex', flex: 1, fontSize: 24, fontWeight: 700 }}>
              {recap.eventsPlayed} {recap.eventsPlayed === 1 ? 'event' : 'events'} · {wins}-{losses}-{ties}
            </span>
            {columns.map((column) => (
              <span
                key={column.label}
                style={{
                  display: 'flex',
                  width: 190,
                  justifyContent: 'flex-end',
                  gap: 8,
                  alignItems: 'baseline',
                  fontSize: 20,
                  letterSpacing: 2,
                  color: FAINT,
                  textTransform: 'uppercase',
                }}
              >
                {column.label}
                <span style={{ fontSize: 17 }}>{compact(column.total)}</span>
              </span>
            ))}
          </div>

          <Row
            label="Season best npOPR"
            value={num(stats?.opr ?? null, 0)}
            tone={TEAL}
            columns={columns.map((column) => ({
              main: rank(column.place),
              note: share(column.place, column.total),
            }))}
          />
          <Row
            label="auOPR / teOPR"
            value={`${num(stats?.auto ?? null, 0)} / ${num(stats?.teleop ?? null, 0)}`}
            columns={columns.map((column) => ({
              main: `${rank(column.scope?.auto.rank ?? null)} / ${rank(column.scope?.teleop.rank ?? null)}`,
              note: '',
            }))}
          />
          <Row
            label="Season best match"
            value={num(recap.bestMatch, 0)}
            tone={TEAL}
            columns={columns.map(() => ({ main: '', note: '' }))}
          />
          <Row
            label="Win rate · alliance points"
            value={`${winRate === null ? '--' : `${winRate}%`} · ${compact(recap.totalPoints)}`}
            tone={GREEN}
            columns={columns.map(() => ({ main: '', note: '' }))}
            last
          />
        </div>

        {/* Два ответа, за которыми обычно и лезут в итоги сезона. */}
        <div style={{ display: 'flex', gap: 16, marginTop: 16 }}>
          <Panel title="Highest OPR event">
            <span style={{ fontSize: 30, fontWeight: 700, lineHeight: 1.15 }}>
              {recap.bestEvent?.name ?? '--'}
            </span>
            <span style={{ fontSize: 21, color: MUTED }}>
              {[recap.bestEvent?.date, recap.bestEvent?.opr ? `npOPR ${num(recap.bestEvent.opr, 1)}` : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </Panel>

          <Panel title="Best partner">
            <span style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span style={{ fontFamily: 'Anton', fontSize: 34, color: TEAL }}>
                {recap.bestPartner?.teamNumber ?? '--'}
              </span>
              <span style={{ fontSize: 24, fontWeight: 700 }}>{recap.bestPartner?.name ?? ''}</span>
            </span>
            <span style={{ fontSize: 21, color: MUTED }}>
              {recap.mostPlayedWith
                ? `most matches: ${recap.mostPlayedWith.teamNumber} · ${recap.mostPlayedWith.matches}`
                : ''}
            </span>
          </Panel>
        </div>

        {/* Как шёл сезон: по столбику на турнир. */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            marginTop: 16,
            padding: 22,
            borderRadius: 20,
            background: CARD,
            border: `1px solid ${LINE}`,
          }}
        >
          <span style={{ fontSize: 20, letterSpacing: 3, color: FAINT, textTransform: 'uppercase' }}>
            npOPR by event
          </span>

          <div style={{ display: 'flex', flex: 1, alignItems: 'flex-end', gap: 14, marginTop: 14 }}>
            {recap.events.map((event) => {
              const height = Math.max(10, ((event.opr ?? 0) / peak) * 100);

              return (
                <div
                  key={event.code}
                  style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', gap: 6 }}
                >
                  <span style={{ fontSize: 22, fontWeight: 700 }}>{num(event.opr, 0)}</span>
                  <div
                    style={{
                      display: 'flex',
                      width: '100%',
                      height: `${height}%`,
                      borderRadius: 8,
                      background: TEAL,
                      opacity: 0.85,
                    }}
                  />
                  <span style={{ fontSize: 17, color: FAINT }}>{event.code}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            marginTop: 16,
            fontSize: 21,
            color: MUTED,
          }}
        >
          every FTC team and event at&nbsp;
          <span style={{ color: RED, fontWeight: 700 }}>{siteHost()}</span>
        </div>
      </div>
    ),
    { width: W, height: H, fonts: fonts.length > 0 ? fonts : undefined },
  );
}

/** Строка таблицы: что измеряли, сколько вышло и какое это место. */
function Row({
  label,
  value,
  tone,
  columns,
  last = false,
}: {
  label: string;
  value: string;
  tone?: string;
  columns: { main: string; note: string }[];
  last?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        padding: '14px 22px',
        borderBottom: last ? 'none' : `1px solid ${LINE}`,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1 }}>
        <span style={{ fontSize: 19, letterSpacing: 2, color: FAINT, textTransform: 'uppercase' }}>{label}</span>
        <span style={{ fontFamily: 'Anton', fontSize: 38, color: tone ?? INK, lineHeight: 1.1 }}>{value}</span>
      </div>

      {columns.map((column, index) => (
        <div
          key={index}
          style={{ display: 'flex', flexDirection: 'column', width: 190, alignItems: 'flex-end' }}
        >
          <span style={{ fontSize: 30, fontWeight: 700 }}>{column.main}</span>
          {column.note && <span style={{ fontSize: 18, color: FAINT }}>{column.note}</span>}
        </div>
      ))}
    </div>
  );
}

function Panel({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        gap: 6,
        padding: 22,
        borderRadius: 20,
        background: CARD,
        border: `1px solid ${LINE}`,
      }}
    >
      <span style={{ fontSize: 20, letterSpacing: 3, color: FAINT, textTransform: 'uppercase' }}>{title}</span>
      {children}
    </div>
  );
}
