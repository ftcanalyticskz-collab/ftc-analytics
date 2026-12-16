import { ImageResponse } from 'next/og';
import { getSeasonRecap } from '@/lib/seasonRecap';
import { seasonInfo } from '@/lib/seasons';
import { weekOf } from '@/lib/seasonWeeks';
import { countryCode, flagSrc } from '@/lib/flags';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { cleanName, num, POST_W } from '@/lib/postChrome';
import type { RecapEvent } from '@/lib/seasonRecap';
import type { ReactNode } from 'react';

/**
 * Итоги сезона картинкой -- та же карточка, что открывает кнопка «Season
 * Wrapped» на странице команды (`SeasonRecapCard.tsx`), только запечённая в
 * PNG. Раньше здесь лежала светлая карточка в чужой палитре (общей для всех
 * картинок постов из `postChrome.tsx`) -- своя тёмная копия палитры и
 * примитивов нужна здесь по той же причине, что и у турнирного разбора: не
 * трогать `postChrome.tsx`, которым пользуются ещё восемь шаблонов.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// Палитра -- как у живой карточки (`SeasonRecapCard.tsx`): приглушённый
// сине-серый акцент `--c-crimson-text`, не кричащий красный.
const D = {
  bg: '#0d0d0d',
  card: '#171717',
  line: '#2c2c2c',
  ink: '#ededed',
  muted: '#a3a3a3',
  faint: '#8a8a8a',
  accent: '#809095',
  gold: '#e0b84a',
  win: '#34d399',
} as const;

/** Doubles as the live `RankGrid`'s own `sharePct` -- the field slice a rank beat. */
function sharePct(rank: number | null | undefined, total: number | null | undefined): string | null {
  if (!rank || !total) return null;
  return `${Math.round((rank / total) * 100)}%`;
}

/** One lead-plus-cells row of the matrix below, bordered like the live `Row`. */
function MatrixRow({ lead, cells, last = false }: { lead: ReactNode; cells: ReactNode[]; last?: boolean }) {
  const line = last ? 'none' : `1px solid ${D.line}`;
  return (
    <div style={{ display: 'flex', width: '100%', borderBottom: line }}>
      <div style={{ display: 'flex', flexDirection: 'column', flex: 1.2, gap: 2, padding: '12px 14px', borderRight: `1px solid ${D.line}` }}>
        {lead}
      </div>
      {cells.map((cell, index) => (
        <div
          key={index}
          style={{
            display: 'flex',
            flexDirection: 'column',
            flex: 1,
            alignItems: 'center',
            justifyContent: 'center',
            gap: 2,
            padding: '12px 8px',
            textAlign: 'center',
            borderLeft: index > 0 ? `1px solid ${D.line}` : 'none',
          }}
        >
          {cell}
        </div>
      ))}
    </div>
  );
}

function Block({ title, aside, children }: { title: string; aside?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        gap: 12,
        padding: 18,
        borderRadius: 14,
        background: D.card,
        border: `1px solid ${D.line}`,
      }}
    >
      {/* `width: '100%'` on this card, not just on the row inside it: the
          card itself has no flex-grow in its own row wrapper, so it was
          shrinking to hug its content -- and for the progression block that
          content is six narrow columns, so the card (and everything in it)
          collapsed to a sliver on the left instead of spanning the post. */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span style={{ display: 'flex', fontSize: 15, fontFamily: 'Archivo', letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>
          {title}
        </span>
        {aside}
      </div>
      {children}
    </div>
  );
}

/** Tile-pair below the summary: highest-OPR event and best-ranked event -- the one thing the earlier PNG left out that the live "Season analysis" card on the site has. */
function EventTile({ label, event, mode, season }: { label: string; event: RecapEvent | null; mode: 'opr' | 'rank'; season: number }) {
  const week = event ? weekOf(season, event.date) : null;
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 4, padding: '14px 18px', borderRadius: 14, background: D.card, border: `1px solid ${D.line}` }}>
      <span style={{ display: 'flex', fontSize: 13, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>{label}</span>
      {event ? (
        <>
          <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', color: D.accent, lineHeight: 1 }}>
            {mode === 'opr' ? num(event.opr, 1) : event.rank ? `#${event.rank}` : '--'}
          </span>
          <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>{cleanName(event.name ?? event.code, 28)}</span>
          <span style={{ display: 'flex', fontSize: 13, color: D.muted, gap: 6 }}>
            {mode === 'rank' ? `${event.wins}-${event.losses}-${event.ties}` : (event.date ?? '')}
            {week !== null ? ` · W${week}` : ''}
            {event.awards.length > 0 && (
              <span style={{ display: 'flex', gap: 4 }}>
                {event.awards.map((badge) => (
                  <span
                    key={badge}
                    style={{ display: 'flex', fontSize: 10, fontFamily: 'Archivo', color: D.gold, background: 'rgba(13,13,13,0.7)', padding: '2px 6px', borderRadius: 999 }}
                  >
                    {badge}
                  </span>
                ))}
              </span>
            )}
          </span>
        </>
      ) : (
        <span style={{ display: 'flex', fontSize: 14, color: D.faint }}>--</span>
      )}
    </div>
  );
}

/** Small avatar+number pairs for one side of the best match. */
function TeamStrip({ teams, avatars }: { teams: { teamNumber: number; name: string | null }[]; avatars: Map<number, string> }) {
  return (
    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
      {teams.map((team) => (
        <span key={team.teamNumber} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {avatars.get(team.teamNumber) ? (
            <img src={avatars.get(team.teamNumber)} width={20} height={20} style={{ width: 20, height: 20, borderRadius: 20 }} />
          ) : null}
          <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: D.ink }}>{team.teamNumber}</span>
        </span>
      ))}
    </span>
  );
}

function PartnerBlock({
  title,
  teamNumber,
  name,
  avatar,
  sub,
}: {
  title: string;
  teamNumber: number | null;
  name: string | null;
  avatar: string | undefined;
  sub: string | null;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 10, padding: 16, borderRadius: 14, background: D.card, border: `1px solid ${D.line}` }}>
      <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>{title}</span>
      {teamNumber ? (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          {avatar ? (
            <img src={avatar} width={44} height={44} style={{ width: 44, height: 44, borderRadius: 44, objectFit: 'cover', border: `2px solid ${D.line}` }} />
          ) : (
            <div style={{ display: 'flex', width: 44, height: 44 }} />
          )}
          <div style={{ display: 'flex', flexDirection: 'column' }}>
            <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: D.accent }}>{teamNumber}</span>
            <span style={{ display: 'flex', fontSize: 15, color: D.muted }}>{cleanName(name, 24)}</span>
          </div>
        </div>
      ) : (
        <span style={{ display: 'flex', fontSize: 15, color: D.faint }}>--</span>
      )}
      {sub && <span style={{ display: 'flex', fontSize: 14, color: D.muted }}>{sub}</span>}
    </div>
  );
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

  const origin = new URL(request.url).origin;
  const [fonts, recap] = await Promise.all([recapFonts(), getSeasonRecap(teamNumber, season)]);
  if (!recap || !recap.competed) return new Response('No season to recap', { status: 404 });

  const stats = recap.stats;
  const peak = Math.max(1, ...recap.progression.map((point) => point.opr ?? 0));
  const bestRanked = [...recap.events].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))[0] ?? null;

  const bestMatchTeams = [
    ...(recap.bestMatchDetail?.partners.map((team) => team.teamNumber) ?? []),
    ...(recap.bestMatchDetail?.opponents.map((team) => team.teamNumber) ?? []),
  ];
  const avatarNumbers = [
    teamNumber,
    ...(recap.bestPartner ? [recap.bestPartner.teamNumber] : []),
    ...(recap.mostPlayedWith && recap.mostPlayedWith.teamNumber !== recap.bestPartner?.teamNumber
      ? [recap.mostPlayedWith.teamNumber]
      : []),
    ...bestMatchTeams,
  ];
  const avatars = await teamAvatars(avatarNumbers, origin);

  const game = seasonInfo(season);
  const flag = countryCode(recap.country);
  const today = new Date().toLocaleDateString('en-US', { year: 'numeric', month: '2-digit', day: '2-digit' });
  const scopes = stats?.scopes;
  const region = recap.regionStanding;
  // Satori only renders the first child of a `<>...</>` fragment with more
  // than one sibling, so `columns` is computed here, outside the JSX, and
  // each `MatrixRow` below is a direct child of the card div instead of a
  // fragment -- not the three-rows-vanish-to-one bug that produced.
  const matrixColumns: { label: string; total: number | null; oprRank: number | null; autoRank: number | null; teleopRank: number | null }[] = scopes
    ? [
        { label: 'World', total: scopes.world.total, oprRank: scopes.world.opr.rank, autoRank: scopes.world.auto.rank, teleopRank: scopes.world.teleop.rank },
        ...(region?.rank
          ? [{ label: recap.state ?? 'Region', total: region.total, oprRank: region.rank, autoRank: recap.regionAutoRank, teleopRank: recap.regionTeleopRank }]
          : []),
      ]
    : [];

  /**
   * 1080x1920 -- Stories/Reels, нативный кадр и у Instagram, и у TikTok
   * (`POST_W`/`POST_H` остаются 1080x1350 для остальных восьми шаблонов
   * `postChrome.tsx`, которых этот кадр не касается). Контент встаёт по
   * центру кадра, а не прилипает к шапке: у короткого сезона (одно-два
   * события) иначе ниже прогрессии остаётся голое чёрное поле до самого
   * подвала -- с центровкой тот же воздух распределяется поровну сверху и
   * снизу и читается как нарочный отступ, а не как недогруженная картинка.
   */
  const height = 1920;

  const filename = `ftc-${teamNumber}-${season}.png`;
  return new ImageResponse(
    (
      <div
        style={{
          width: POST_W,
          height,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'center',
          background: D.bg,
          padding: '40px 44px 36px',
          fontFamily: 'PT Sans',
          color: D.ink,
        }}
      >
        {/* Шапка. */}
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 20 }}>
          {avatars.get(teamNumber) ? (
            <img
              src={avatars.get(teamNumber)}
              width={92}
              height={92}
              style={{ width: 92, height: 92, borderRadius: 16, objectFit: 'cover', border: `1px solid ${D.line}` }}
            />
          ) : (
            <div style={{ display: 'flex', width: 92, height: 92, borderRadius: 16, background: D.card, border: `1px solid ${D.line}` }} />
          )}

          <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 2, overflow: 'hidden' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
              <span style={{ display: 'flex', fontSize: 50, fontFamily: 'Archivo', color: D.accent, lineHeight: 1 }}>
                {teamNumber}
              </span>
              {flag && <img src={`${origin}${flagSrc(flag, 40)}`} width={28} height={21} style={{ borderRadius: 3 }} />}
              {recap.state && <span style={{ display: 'flex', fontSize: 18, color: D.muted }}>{recap.state}</span>}
            </div>
            <span style={{ display: 'flex', fontSize: 28, fontFamily: 'Archivo', lineHeight: 1.1 }}>{recap.name ?? ''}</span>
            <span style={{ display: 'flex', fontSize: 16, letterSpacing: 2, color: D.faint, textTransform: 'uppercase' }}>
              Season analysis
            </span>
            <span style={{ display: 'flex', fontSize: 14, color: D.faint }}>
              {season} — {game.game} · {today}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo' }}>
              <span style={{ color: D.ink }}>FTC</span>
              <span style={{ color: D.accent }}>Analytics</span>
            </span>
            <img src={`${origin}${game.logo}`} width={56} height={56} style={{ width: 56, height: 56, borderRadius: 10 }} />
          </div>
        </div>

        {/* Сводка в три масштаба: мир и область -- та же матрица, что в живой
            «Season analysis» карточке на сайте (`SeasonRecapCard.tsx`'s
            `RankGrid`), а не три карточки по отдельности, как раньше. */}
        {scopes && (
          <div style={{ display: 'flex', flexDirection: 'column', marginTop: 18, borderRadius: 14, border: `1px solid ${D.line}`, overflow: 'hidden', background: D.card }}>
            <MatrixRow
              lead={
                <>
                  <span style={{ display: 'flex', fontSize: 15, fontFamily: 'Archivo', color: D.ink }}>
                    {recap.eventsPlayed} events
                  </span>
                  <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: D.accent }}>
                    {recap.record.wins}-{recap.record.losses}-{recap.record.ties}
                  </span>
                </>
              }
              cells={matrixColumns.map((column) => (
                <>
                  <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: D.ink, textTransform: 'uppercase' }}>{column.label}</span>
                  {column.total && <span style={{ display: 'flex', fontSize: 12, color: D.muted }}>{column.total.toLocaleString('en-US')}</span>}
                </>
              ))}
            />
            <MatrixRow
              lead={
                <>
                  <span style={{ display: 'flex', fontSize: 34, fontFamily: 'Archivo', color: D.accent, lineHeight: 1 }}>
                    {num(scopes.world.opr.value, 1)}
                  </span>
                  <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>OPR</span>
                </>
              }
              cells={matrixColumns.map((column) => {
                const share = sharePct(column.oprRank, column.total);
                return column.oprRank ? (
                  <>
                    <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', color: D.ink }}>#{column.oprRank}</span>
                    {share && <span style={{ display: 'flex', fontSize: 12, color: D.accent }}>{share}</span>}
                  </>
                ) : (
                  <span style={{ display: 'flex', fontSize: 13, color: D.faint }}>--</span>
                );
              })}
            />
            <MatrixRow
              lead={
                <span style={{ display: 'flex', fontSize: 13, fontFamily: 'Archivo', color: D.ink }}>
                  {num(scopes.world.auto.value, 1)} <span style={{ color: D.muted, marginLeft: 4, marginRight: 4 }}>Autonomous</span> /{' '}
                  {num(scopes.world.teleop.value, 1)} <span style={{ color: D.muted, marginLeft: 4 }}>TeleOp</span>
                </span>
              }
              cells={matrixColumns.map((column) => (
                <span style={{ display: 'flex', fontSize: 16, fontFamily: 'Archivo', color: D.ink }}>
                  {column.autoRank ? `#${column.autoRank}` : '--'} / {column.teleopRank ? `#${column.teleopRank}` : '--'}
                </span>
              ))}
              last
            />

            <div style={{ display: 'flex', width: '100%', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: '12px 14px', borderTop: `1px solid ${D.line}` }}>
              <span style={{ display: 'flex', fontSize: 20, fontFamily: 'Archivo', color: D.accent, lineHeight: 1 }}>{num(recap.bestMatch, 0)}</span>
              <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>Best match score</span>
              {recap.bestMatchDetail && (
                <span style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                  <TeamStrip teams={recap.bestMatchDetail.partners} avatars={avatars} />
                  {recap.bestMatchDetail.opponents.length > 0 && (
                    <>
                      <span style={{ display: 'flex', fontSize: 11, fontFamily: 'Archivo', color: D.faint, textTransform: 'uppercase' }}>vs</span>
                      <TeamStrip teams={recap.bestMatchDetail.opponents} avatars={avatars} />
                    </>
                  )}
                  {recap.bestMatchDetail.eventName && (
                    <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>{'· '}{recap.bestMatchDetail.eventName}</span>
                  )}
                </span>
              )}
            </div>

            <div style={{ display: 'flex', width: '100%', flexWrap: 'wrap', alignItems: 'baseline', gap: 20, padding: '12px 14px', borderTop: `1px solid ${D.line}` }}>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ display: 'flex', fontSize: 20, fontFamily: 'Archivo', color: D.accent }}>
                  {recap.winRate !== null ? `${(recap.winRate * 100).toFixed(1)}%` : '--'}
                </span>
                <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>Win rate</span>
              </span>
              <span style={{ display: 'flex', alignItems: 'baseline', gap: 6 }}>
                <span style={{ display: 'flex', fontSize: 20, fontFamily: 'Archivo', color: D.accent }}>{num(recap.totalPoints, 0)}</span>
                <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>Total points</span>
              </span>
            </div>
          </div>
        )}

        {/* Турнир с лучшим OPR и лучший по месту -- то, что было на живой
            карточке сайта (`SeasonRecapCard.tsx`'s `EventTiles`), а в PNG
            отсутствовало вовсе. */}
        {(recap.bestEvent || bestRanked) && (
          <div style={{ display: 'flex', gap: 14, marginTop: 14 }}>
            <EventTile label="Highest OPR event" event={recap.bestEvent} mode="opr" season={season} />
            <EventTile label="Best event" event={bestRanked} mode="rank" season={season} />
          </div>
        )}

        {/* Партнёры. */}
        {(recap.bestPartner || recap.mostPlayedWith) && (
          <div style={{ display: 'flex', gap: 14, marginTop: 14 }}>
            <PartnerBlock
              title="Best partner"
              teamNumber={recap.bestPartner?.teamNumber ?? null}
              name={recap.bestPartner?.name ?? null}
              avatar={recap.bestPartner ? avatars.get(recap.bestPartner.teamNumber) : undefined}
              sub={recap.bestPartner ? `${recap.bestPartner.matches} matches · avg ${num(recap.bestPartner.averageScore, 0)}` : null}
            />
            <PartnerBlock
              title="Most matches together"
              teamNumber={recap.mostPlayedWith?.teamNumber ?? null}
              name={recap.mostPlayedWith?.name ?? null}
              avatar={recap.mostPlayedWith ? avatars.get(recap.mostPlayedWith.teamNumber) : undefined}
              sub={recap.mostPlayedWith ? `${recap.mostPlayedWith.matches} matches · avg ${num(recap.mostPlayedWith.averageScore, 0)}` : null}
            />
          </div>
        )}

        {/* Прогрессия OPR по турнирам, с наградами на столбике рекорда. */}
        {recap.progression.length > 0 && (
          <div style={{ display: 'flex', marginTop: 14 }}>
            <Block title="npOPR progression">
              {/* `width: '100%'` явно: без него Satori сжимает `flex: 1`
                  колонки до содержимого вместо деления полной ширины блока,
                  и цифры/даты у каждого турнира наезжают друг на друга. */}
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 16, height: 190, width: '100%' }}>
                {recap.progression.map((point) => {
                  const best = (point.opr ?? 0) === peak;
                  const height = Math.max(((point.opr ?? 0) / peak) * 100, 12);
                  return (
                    <div
                      key={point.eventCode}
                      style={{ display: 'flex', flexDirection: 'column', flex: 1, alignItems: 'center', overflow: 'hidden' }}
                    >
                      <span style={{ display: 'flex', fontSize: 18, fontFamily: 'Archivo', color: best ? D.accent : D.ink }}>
                        {num(point.opr, 0)}
                      </span>
                      <div style={{ display: 'flex', width: '100%', height: 130, alignItems: 'flex-end' }}>
                        <div
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 3,
                            width: '100%',
                            height: `${height}%`,
                            borderRadius: 8,
                            background: best ? D.accent : '#3a3a3a',
                            paddingTop: 5,
                          }}
                        >
                          {point.awards.map((badge) => (
                            <span
                              key={badge}
                              style={{
                                display: 'flex',
                                fontSize: 10,
                                fontFamily: 'Archivo',
                                color: D.gold,
                                background: 'rgba(13,13,13,0.7)',
                                padding: '2px 6px',
                                borderRadius: 999,
                              }}
                            >
                              {badge}
                            </span>
                          ))}
                        </div>
                      </div>
                      <span style={{ display: 'flex', fontSize: 12, color: D.faint }}>{point.date ?? ''}</span>
                      <span style={{ display: 'flex', fontSize: 11, fontFamily: 'Archivo', color: D.muted }}>
                        {point.eventCode.length > 9 ? `${point.eventCode.slice(0, 8)}…` : point.eventCode}
                      </span>
                    </div>
                  );
                })}
              </div>
            </Block>
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 32, paddingTop: 18 }}>
          <div style={{ display: 'flex', width: '100%', height: 2, background: D.line }} />
          <span style={{ display: 'flex', fontSize: 20, fontFamily: 'Archivo', color: D.faint, marginTop: 14 }}>
            every FTC team and event at ftcanalytics.kz
          </span>
        </div>
      </div>
    ),
    {
      width: POST_W,
      height,
      fonts,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    },
  );
}
