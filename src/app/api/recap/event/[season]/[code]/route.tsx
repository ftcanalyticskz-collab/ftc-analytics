import { ImageResponse } from 'next/og';
import { getEventPage } from '@/lib/event';
import { advancePoints } from '@/lib/advancePoints';
import { allianceRole, awardMeta } from '@/lib/awards';
import { eventTypeLabel } from '@/lib/eventTypes';
import { countryCode, flagSrc } from '@/lib/flags';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { teamTag } from '@/components/ui';
import {
  Avatar,
  C,
  Eyebrow,
  Place,
  POST_H,
  POST_W,
  PostFooter,
  PostFrame,
  PostHeader,
  Score,
  cleanName,
  dateRange,
  num,
} from '@/lib/postChrome';

/**
 * Итоги турнира картинкой, 1080x1350.
 *
 * Отвечает на три вопроса, которые задают после турнира: кто выиграл, кто
 * выходит дальше, кто был сильнее всех по игре. Финал -- одна карточка,
 * победитель над финалистом, а не два одинаковых блока рядом: это разные
 * по важности места, и бланк должен это читаться без подписи. Обе таблицы
 * ниже -- не сетка одинаковых клеток с числом и подписью под ним, а ранг:
 * большая цифра на полосе (видно сразу, у кого сколько) и одна строка
 * разбора под именем вместо шести подписанных ячеек.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Сколько строк в каждой таблице.
 *
 * Семь -- обычный размер списка проходящих с квалификационного турнира, и
 * обрезать его на четырёх значило бы оставить за кадром три команды, которые
 * на самом деле прошли. Три строки под верхний OPR -- то, что остаётся на
 * высоте 1350, когда под каждой строкой продвижения есть ещё и строка
 * разбора (крупный шрифт числа «геройской» строки Score там не нужен --
 * компактный вариант и держит три строки без наезда на подпись внизу).
 */
const ADVANCE_ROWS = 7;
const TOP_OPR_ROWS = 3;
/** Столько же строк, но когда таблица продвижения не рисуется вовсе. */
const TOP_OPR_ROWS_ALONE = 13;

/** Разбор очков продвижения в одну строку вместо отдельной ячейки на каждое. */
function advanceBreakdown(
  row: { qual: number; qualRank: number | null; alliance: number | null; playoff: number; award: number },
  seed: number | null,
  playoffResult: string | null,
  awardLabel: string | null,
): string {
  const parts: string[] = [`Qual ${row.qualRank === null ? row.qual : `#${row.qualRank}`}`];
  if (seed !== null) parts.push(`Alliance ${seed}`);
  if (playoffResult) parts.push(playoffResult);
  if (awardLabel) parts.push(awardLabel);
  return parts.join('  ·  ');
}

function oprBreakdown(row: {
  autoOpr: number | null;
  teleOpr: number | null;
  endgameOpr: number | null;
  wins: number;
  losses: number;
  rank: number | null;
}): string {
  const parts = [
    `Auto ${num(row.autoOpr, 1)}`,
    `Tele ${num(row.teleOpr === null ? null : row.teleOpr + (row.endgameOpr ?? 0), 1)}`,
    `${row.wins}-${row.losses}`,
  ];
  if (row.rank !== null) parts.push(`Rank #${row.rank}`);
  return parts.join('  ·  ');
}

/** Строка ранга: место, аватар, имя, разбор под ним, большое число на полосе справа. */
function RankRow({
  place,
  teamNumber,
  name,
  avatar,
  breakdown,
  value,
  unit,
  share,
  hero,
}: {
  place: number;
  teamNumber: number;
  name: string;
  avatar: string | undefined;
  breakdown: string;
  value: string;
  unit: string;
  share: number;
  /** Первая строка таблицы -- чуть крупнее, как первая полоса на бланке. */
  hero?: boolean;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        padding: '8px 16px 8px 10px',
        borderRadius: 14,
        background: hero ? C.cardHi : C.card,
        border: `1px solid ${hero ? C.heroEdge : C.line}`,
      }}
    >
      <Place n={place} size={hero ? 38 : 34} />
      <Avatar src={avatar} tag={teamTag(name, teamNumber)} size={hero ? 40 : 36} />
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
        <span style={{ fontSize: hero ? 24 : 22, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.1 }}>
          {teamNumber} <span style={{ color: C.muted, fontSize: 16 }}>{name}</span>
        </span>
        {/* Было C.faint (#5d636f), затем C.muted (~5.7:1) -- всё ещё тускло
            рядом с жирным номером строкой выше. C.ink здесь, обычным
            начертанием: вторично по весу, не по недостающему контрасту. */}
        <span style={{ fontSize: 15, color: C.ink, lineHeight: 1.25 }}>{breakdown}</span>
      </div>
      <Score
        value={value}
        unit={unit}
        share={share}
        width={200}
        numberWidth={hero ? 110 : 95}
        compact={!hero}
      />
    </div>
  );
}

export async function GET(
  request: Request,
  { params }: { params: Promise<{ season: string; code: string }> },
) {
  const { season: seasonParam, code } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season) || !code) return new Response('Bad request', { status: 400 });

  const origin = new URL(request.url).origin;
  const [fonts, page] = await Promise.all([recapFonts(), getEventPage(season, code)]);
  if (!page) return new Response('No such event', { status: 404 });

  const names = new Map(page.teams.map((row) => [row.teamNumber, row.name ?? null]));
  const named = (team: number, limit = 24) => cleanName(names.get(team), limit);

  /**
   * Кресло в альянсе читается из места в награде, а не из сетки плей-офф:
   * FIRST кодирует им капитана и порядок выбора, и это официальная запись.
   */
  const seat = (want: 'W' | 'F') =>
    page.awards
      .filter((award) => allianceRole(award.name, award.series)?.code.startsWith(want))
      .sort((a, b) => a.series - b.series)
      .map((award) => ({ number: award.teamNumber, name: named(award.teamNumber, 18) }));

  const winners = seat('W');
  const finalists = seat('F');

  /** Посевной номер альянса -- по его составу; без ключа FIRST его просто нет. */
  const seedOf = (roster: { number: number }[]): number | null => {
    const first = roster[0]?.number;
    if (first === undefined) return null;
    const found = page.alliances.find((alliance) =>
      [alliance.captain, ...alliance.picks, alliance.backup].includes(first),
    );
    return found?.number ?? null;
  };

  /** Inspire 1-2-3: высшая награда FTC, остальное -- на странице турнира. */
  const inspire = page.awards
    .filter((award) => /inspire/i.test(award.name) && !award.person)
    .sort((a, b) => a.series - b.series)
    .slice(0, 3);

  /**
   * Очки продвижения по разделу 4 мануала -- то же, что показывает вкладка
   * «Дальше». Помечено «provisional» потому, что это наш расчёт по мануалу,
   * а не опубликованный FIRST список: до объявления организаторов
   * официального списка не существует.
   */
  const queue = advancePoints({
    awards: page.awards,
    alliances: page.alliances,
    matches: page.matches,
    ranking: page.teams.map((row) => ({
      teamNumber: row.teamNumber,
      rank: row.rank,
      avgScore: row.avgScore,
    })),
  }).slice(0, ADVANCE_ROWS);

  /**
   * Размер турнира: команды, которые сыграли, и матчи по типам.
   *
   * Провайдер отдаёт и тех, кто зарегистрировался, но не вышел на поле, --
   * на этом турнире таких одна. «26 команд» при 25 сыгравших это не округление,
   * а другая величина, и в итогах нужна вторая.
   */
  const played = page.teams.filter((row) => row.matchesPlayed > 0).length || page.statistics.teamCount;
  const quals = page.matches.filter((m) => m.played && m.level === 'qualification').length;
  const playoffs = page.matches.filter((m) => m.played && (m.level === 'playoff' || m.level === 'final')).length;

  /**
   * Был ли на турнире плей-офф.
   *
   * Лиговый митинг -- это только квалификация: ни альянсов, ни наград, ни
   * продвижения. Рисовать ему пустые блоки «not published» и столбцы из
   * прочерков значит обещать читателю данные, которых не бывает; вместо них
   * карточка отдаёт место длинному списку по OPR.
   */
  const hasPlayoff = playoffs > 0;

  const topOpr = page.teams
    .filter((row) => row.opr !== null)
    .sort((a, b) => (b.opr ?? 0) - (a.opr ?? 0))
    .slice(0, hasPlayoff ? TOP_OPR_ROWS : TOP_OPR_ROWS_ALONE);

  const maxTotal = Math.max(1, ...queue.map((row) => row.total));
  const maxOpr = Math.max(1, ...topOpr.map((row) => row.opr ?? 0));

  const allianceOf = new Map<number, number>();
  for (const alliance of page.alliances) {
    for (const team of [alliance.captain, ...alliance.picks, alliance.backup]) {
      if (typeof team === 'number' && !allianceOf.has(team)) allianceOf.set(team, alliance.number);
    }
  }
  const awardOf = new Map<number, string>();
  for (const award of page.awards) {
    if (allianceRole(award.name, award.series) || award.person) continue;
    if (!awardOf.has(award.teamNumber)) {
      const place = award.series > 1 ? ` ${award.series}` : '';
      awardOf.set(award.teamNumber, `${awardMeta(award.name).label.replace(/ Award$/, '')}${place}`);
    }
  }
  const won = new Set(winners.map((row) => row.number));
  const lost = new Set(finalists.map((row) => row.number));

  const avatars = await teamAvatars(
    [
      ...winners.map((row) => row.number),
      ...finalists.map((row) => row.number),
      ...inspire.map((row) => row.teamNumber),
      ...queue.map((row) => row.teamNumber),
      ...topOpr.map((row) => row.teamNumber),
    ],
    origin,
  );

  const cc = countryCode(page.event.country);
  const where = [page.event.city, page.event.country].filter(Boolean).join(', ');
  const dates = dateRange(page.event.startDate ?? null, page.event.endDate ?? null);

  /**
   * Финал одной карточкой: победитель над финалистом, а не два блока
   * рядом -- так видно, кто кого обошёл, без двух одинаковых рамок.
   */
  const FinalsSeat = ({
    label,
    seed,
    teams,
    hero,
  }: {
    label: string;
    seed: number | null;
    teams: { number: number; name: string }[];
    hero: boolean;
  }) => (
    <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: hero ? '4px 0 10px' : '10px 0 0' }}>
      <span
        style={{
          fontSize: 17,
          fontFamily: 'Archivo',
          color: hero ? C.gold : C.faint,
          letterSpacing: 1,
          width: 118,
        }}
      >
        {label}
      </span>
      {seed !== null && <span style={{ fontSize: 15, color: C.faint, width: 90 }}>{`Alliance ${seed}`}</span>}
      <div style={{ display: 'flex', gap: 14, flex: 1 }}>
        {teams.length === 0 && <span style={{ fontSize: 18, color: C.faint }}>not published</span>}
        {teams.map((team) => (
          <div key={team.number} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Avatar src={avatars.get(team.number)} tag={teamTag(team.name, team.number)} size={hero ? 38 : 32} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: hero ? 24 : 20, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.1 }}>
                {team.number}
              </span>
              <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.2 }}>{team.name}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    new ImageResponse(
      (
        <PostFrame>
          <PostHeader title="Event" accent="Recap" />

          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 14 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 48, fontFamily: 'Archivo', color: C.onDark, lineHeight: 1.05 }}>
                {cleanName(page.event.name, 30)}
              </span>
              {cc && (
                <img
                  src={`${origin}${flagSrc(cc, 80)}`}
                  width={44}
                  height={33}
                  style={{ width: 44, height: 33, borderRadius: 3, objectFit: 'cover' }}
                />
              )}
            </div>
            <span style={{ fontSize: 22, color: C.onDarkMuted, marginTop: 6 }}>
              {[page.event.type ? eventTypeLabel(page.event.type) : null, dates, where]
                .filter(Boolean)
                .join('   •   ')}
            </span>
            <span style={{ fontSize: 20, color: C.onDarkMuted, marginTop: 2 }}>
              {`${played} teams   •   ${quals} qualification matches   •   ${playoffs} playoff matches`}
            </span>
          </div>

          {hasPlayoff && (
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                marginTop: 14,
                padding: '2px 16px',
                borderRadius: 16,
                background: C.cardHi,
                border: `1px solid ${C.heroEdge}`,
              }}
            >
              <FinalsSeat label="WINNER" seed={seedOf(winners)} teams={winners} hero />
              <FinalsSeat label="FINALIST" seed={seedOf(finalists)} teams={finalists} hero={false} />
            </div>
          )}

          {inspire.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                marginTop: 10,
                padding: '9px 14px',
                borderRadius: 16,
                background: C.card,
                border: '1px solid #ece6d0',
                boxShadow: '0 2px 5px rgba(0,0,0,0.10)',
              }}
            >
              {inspire.map((award) => (
                <div key={award.teamNumber} style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                  <span
                    style={{
                      fontSize: 16,
                      fontFamily: 'Archivo',
                      color: '#ffffff',
                      background: award.series <= 1 ? C.gold : C.faint,
                      padding: '4px 9px',
                      borderRadius: 7,
                    }}
                  >
                    {`Inspire ${award.series || 1}`}
                  </span>
                  <Avatar
                    src={avatars.get(award.teamNumber)}
                    tag={teamTag(named(award.teamNumber), award.teamNumber)}
                    size={34}
                  />
                  <div style={{ display: 'flex', flexDirection: 'column' }}>
                    <span style={{ fontSize: 22, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.1 }}>
                      {award.teamNumber}
                    </span>
                    <span style={{ fontSize: 13, color: C.muted, lineHeight: 1.2 }}>
                      {named(award.teamNumber, 14)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {hasPlayoff && queue.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              <Eyebrow>{'Advancement rank  ·  provisional'}</Eyebrow>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {queue.map((row, index) => (
                  <RankRow
                    key={row.teamNumber}
                    place={index + 1}
                    teamNumber={row.teamNumber}
                    name={named(row.teamNumber, 18)}
                    avatar={avatars.get(row.teamNumber)}
                    breakdown={advanceBreakdown(
                      row,
                      allianceOf.get(row.teamNumber) ?? null,
                      won.has(row.teamNumber) ? 'Winner' : lost.has(row.teamNumber) ? 'Finalist' : null,
                      awardOf.get(row.teamNumber) ?? null,
                    )}
                    value={String(row.total)}
                    unit="pts"
                    share={row.total / maxTotal}
                    hero={index === 0}
                  />
                ))}
              </div>
            </div>
          )}

          {topOpr.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 14 }}>
              <Eyebrow>{'Top npOPR at this event'}</Eyebrow>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {topOpr.map((row, index) => (
                  <RankRow
                    key={row.teamNumber}
                    place={index + 1}
                    teamNumber={row.teamNumber}
                    name={named(row.teamNumber, 18)}
                    avatar={avatars.get(row.teamNumber)}
                    breakdown={oprBreakdown(row)}
                    value={num(row.opr, 1)}
                    unit="npOPR"
                    share={(row.opr ?? 0) / maxOpr}
                    hero={index === 0}
                  />
                ))}
              </div>
            </div>
          )}

          <PostFooter />
        </PostFrame>
      ),
      { width: POST_W, height: POST_H, fonts },
    )
  );
}
