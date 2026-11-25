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
  POST_H,
  POST_W,
  PostFooter,
  PostFrame,
  PostHeader,
  cleanName,
  dateRange,
  num,
} from '@/lib/postChrome';

/**
 * Итоги турнира картинкой, 1080x1350.
 *
 * Отвечает на три вопроса, которые задают после турнира, и ровно в том
 * порядке, в каком их задают: кто выиграл, кто выходит дальше, кто был
 * сильнее всех по игре.
 *
 * Вёрстка повторяет формат, который в этой нише уже вылежан: порядок блоков
 * совпадает с порядком вопросов, и выдумывать свой ради непохожести значило
 * бы ухудшить ради непохожести. Знак, домен и палитра -- наши.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * Сколько строк в каждой таблице.
 *
 * Семь -- это обычный размер списка проходящих с квалификационного турнира, и
 * обрезать его на четырёх значило бы оставить за кадром три команды, которые
 * на самом деле прошли. Под верхний OPR тогда остаётся четыре строки: на
 * высоте 1350 эти две таблицы делят один и тот же остаток.
 */
const ADVANCE_ROWS = 7;
const TOP_OPR_ROWS = 4;
/** Столько же строк, но когда таблица продвижения не рисуется вовсе. */
const TOP_OPR_ROWS_ALONE = 13;

/** Колонки таблицы продвижения: шапка и строки берут ширины отсюда. */
const ADV = [
  { label: 'npOPR', width: 96 },
  { label: 'QUAL', width: 86 },
  { label: 'ALLIANCE', width: 100 },
  { label: 'PLAYOFF', width: 88 },
  { label: 'AWARD', width: 132 },
  { label: 'TOTAL', width: 88 },
] as const;

/** Колонки таблицы OPR. */
const OPR = [
  { label: 'npOPR', width: 96 },
  { label: 'auOPR', width: 92 },
  { label: 'teOPR', width: 92 },
  { label: 'RECORD', width: 104 },
  { label: 'QUAL RANK', width: 118 },
] as const;

function Head({ title, note, cols }: { title: string; note?: string; cols: readonly { label: string; width: number }[] }) {
  return (
    <div style={{ display: 'flex', alignItems: 'flex-end', padding: '0 14px 7px' }}>
      <span style={{ fontSize: 21, fontFamily: 'Archivo', color: C.onDark, letterSpacing: 1 }}>{title}</span>
      {note && (
        <span style={{ fontSize: 18, fontFamily: 'Archivo', color: C.red, marginLeft: 11 }}>{note}</span>
      )}
      <span style={{ display: 'flex', marginLeft: 'auto', gap: 0 }}>
        {cols.map((col) => (
          <span
            key={col.label}
            style={{
              display: 'flex',
              justifyContent: 'flex-end',
              width: col.width,
              fontSize: 15,
              fontFamily: 'Archivo',
              color: C.onDarkMuted,
              letterSpacing: 0.8,
            }}
          >
            {col.label}
          </span>
        ))}
      </span>
    </div>
  );
}

/** Ячейка с числом и мелкой подписью под ним -- как на бланке. */
function Cell({
  width,
  value,
  note,
  lead,
}: {
  width: number;
  value: string;
  note?: string | null;
  lead?: boolean;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width }}>
      <span
        style={{
          fontSize: lead ? 27 : 24,
          fontFamily: 'Archivo',
          color: lead ? C.red : C.ink,
          lineHeight: 1.05,
        }}
      >
        {value}
      </span>
      {note && <span style={{ fontSize: 14, color: C.muted, lineHeight: 1.2 }}>{note}</span>}
    </div>
  );
}

function Row({
  place,
  teamNumber,
  name,
  avatar,
  children,
}: {
  place: number;
  teamNumber: number;
  name: string;
  avatar: string | undefined;
  children: React.ReactNode;
}) {
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 11,
        padding: '7px 14px 7px 8px',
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
          width: 36,
          height: 36,
          borderRadius: 10,
          background: place === 1 ? C.red : C.ink,
          color: '#ffffff',
          fontSize: 20,
          fontFamily: 'Archivo',
        }}
      >
        {place}
      </div>
      <Avatar src={avatar} tag={teamTag(name, teamNumber)} size={38} />
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}>
        <span style={{ fontSize: 25, fontFamily: 'Archivo', color: C.red, lineHeight: 1.1 }}>
          {teamNumber}
        </span>
        <span style={{ fontSize: 16, color: C.muted, lineHeight: 1.2 }}>{name}</span>
      </div>
      <span style={{ display: 'flex', marginLeft: 'auto', alignItems: 'center', gap: 0 }}>{children}</span>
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

  const statOf = new Map(page.teams.map((row) => [row.teamNumber, row]));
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

  const AlliancePill = ({ label, seed, teams }: { label: string; seed: number | null; teams: { number: number; name: string }[] }) => (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        flex: 1,
        padding: '11px 14px',
        borderRadius: 16,
        background: C.card,
        border: '1px solid #ece6d0',
        boxShadow: '0 2px 5px rgba(0,0,0,0.10)',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ fontSize: 19, fontFamily: 'Archivo', color: C.muted, letterSpacing: 1 }}>
          {label}
        </span>
        {seed !== null && (
          <span style={{ fontSize: 19, fontFamily: 'Archivo', color: C.red }}>{`Alliance ${seed}`}</span>
        )}
      </div>
      <div style={{ display: 'flex', gap: 14, marginTop: 9 }}>
        {teams.length === 0 && <span style={{ fontSize: 20, color: C.faint }}>not published</span>}
        {teams.map((team) => (
          <div key={team.number} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Avatar src={avatars.get(team.number)} tag={teamTag(team.name, team.number)} size={38} />
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              <span style={{ fontSize: 24, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.1 }}>
                {team.number}
              </span>
              <span style={{ fontSize: 14, color: C.muted, lineHeight: 1.2 }}>{team.name}</span>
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
            <div style={{ display: 'flex', gap: 12, marginTop: 14 }}>
              <AlliancePill label="WINNING ALLIANCE" seed={seedOf(winners)} teams={winners} />
              <AlliancePill label="FINALIST ALLIANCE" seed={seedOf(finalists)} teams={finalists} />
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
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 14 }}>
              <Head title="ADVANCEMENT RANK" note="provisional" cols={ADV} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {queue.map((row, index) => {
                  const stat = statOf.get(row.teamNumber);
                  const seed = allianceOf.get(row.teamNumber) ?? null;
                  const playoff = won.has(row.teamNumber)
                    ? 'Winner'
                    : lost.has(row.teamNumber)
                      ? 'Finalist'
                      : null;

                  return (
                    <Row
                      key={row.teamNumber}
                      place={index + 1}
                      teamNumber={row.teamNumber}
                      name={named(row.teamNumber, 18)}
                      avatar={avatars.get(row.teamNumber)}
                    >
                      <Cell width={ADV[0].width} value={num(stat?.opr ?? null, 1)} />
                      <Cell
                        width={ADV[1].width}
                        value={String(row.qual)}
                        note={row.qualRank === null ? null : `Rank ${row.qualRank}`}
                      />
                      <Cell
                        width={ADV[2].width}
                        value={row.alliance === null ? '--' : String(row.alliance)}
                        note={seed === null ? null : `Alliance ${seed}`}
                      />
                      <Cell width={ADV[3].width} value={String(row.playoff)} note={playoff} />
                      <Cell
                        width={ADV[4].width}
                        value={String(row.award)}
                        note={awardOf.get(row.teamNumber) ?? null}
                      />
                      <Cell width={ADV[5].width} value={String(row.total)} lead />
                    </Row>
                  );
                })}
              </div>
            </div>
          )}

          {topOpr.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', marginTop: 12 }}>
              <Head title="TOP OPR AT THIS EVENT" cols={OPR} />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {topOpr.map((row, index) => (
                  <Row
                    key={row.teamNumber}
                    place={index + 1}
                    teamNumber={row.teamNumber}
                    name={named(row.teamNumber, 18)}
                    avatar={avatars.get(row.teamNumber)}
                  >
                    <Cell width={OPR[0].width} value={num(row.opr, 1)} lead />
                    <Cell width={OPR[1].width} value={num(row.autoOpr, 1)} />
                    <Cell
                      width={OPR[2].width}
                      value={num(row.teleOpr === null ? null : row.teleOpr + (row.endgameOpr ?? 0), 1)}
                    />
                    <Cell width={OPR[3].width} value={`${row.wins}-${row.losses}`} />
                    <Cell width={OPR[4].width} value={row.rank === null ? '--' : `#${row.rank}`} />
                  </Row>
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
