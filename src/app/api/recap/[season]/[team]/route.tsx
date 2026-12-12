import { ImageResponse } from 'next/og';
import { getSeasonRecap } from '@/lib/seasonRecap';
import { seasonInfo } from '@/lib/seasons';
import { countryCode, flagSrc } from '@/lib/flags';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import { cleanName, num, POST_W, POST_H } from '@/lib/postChrome';
import type { RecapEvent } from '@/lib/seasonRecap';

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

const D = {
  bg: '#0d0d0d',
  card: '#171717',
  line: '#2c2c2c',
  ink: '#ededed',
  muted: '#a3a3a3',
  faint: '#8a8a8a',
  red: '#ff2a1f',
  gold: '#e0b84a',
  win: '#22c55e',
} as const;

function RankBlock({ label, rank, total, hero = false }: { label: string; rank: number | null; total: number | null; hero?: boolean }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end' }}>
      <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>{label}</span>
      <span style={{ display: 'flex', fontSize: hero ? 30 : 22, fontFamily: 'Archivo', color: D.ink }}>
        {rank ? `#${rank}` : '--'}
      </span>
      {total && <span style={{ display: 'flex', fontSize: 13, color: D.muted }}>of {total.toLocaleString('en-US')}</span>}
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
function EventTile({ label, event, mode }: { label: string; event: RecapEvent | null; mode: 'opr' | 'rank' }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, gap: 4, padding: '14px 18px', borderRadius: 14, background: D.card, border: `1px solid ${D.line}` }}>
      <span style={{ display: 'flex', fontSize: 13, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>{label}</span>
      {event ? (
        <>
          <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', color: D.red, lineHeight: 1 }}>
            {mode === 'opr' ? num(event.opr, 1) : event.rank ? `#${event.rank}` : '--'}
          </span>
          <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>{cleanName(event.name ?? event.code, 28)}</span>
          <span style={{ display: 'flex', fontSize: 13, color: D.muted, gap: 6 }}>
            {mode === 'rank' ? `${event.wins}-${event.losses}-${event.ties}` : event.date ?? ''}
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
            <span style={{ display: 'flex', fontSize: 24, fontFamily: 'Archivo', color: D.red }}>{teamNumber}</span>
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

  const avatarNumbers = [
    teamNumber,
    ...(recap.bestPartner ? [recap.bestPartner.teamNumber] : []),
    ...(recap.mostPlayedWith && recap.mostPlayedWith.teamNumber !== recap.bestPartner?.teamNumber
      ? [recap.mostPlayedWith.teamNumber]
      : []),
  ];
  const avatars = await teamAvatars(avatarNumbers, origin);

  const game = seasonInfo(season);
  const flag = countryCode(recap.country);

  const filename = `ftc-${teamNumber}-${season}.png`;
  return new ImageResponse(
    (
      <div
        style={{
          width: POST_W,
          height: POST_H,
          display: 'flex',
          flexDirection: 'column',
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
              <span style={{ display: 'flex', fontSize: 50, fontFamily: 'Archivo', color: D.red, lineHeight: 1 }}>
                {teamNumber}
              </span>
              {flag && <img src={`${origin}${flagSrc(flag, 40)}`} width={28} height={21} style={{ borderRadius: 3 }} />}
              {recap.state && <span style={{ display: 'flex', fontSize: 18, color: D.muted }}>{recap.state}</span>}
            </div>
            <span style={{ display: 'flex', fontSize: 28, fontFamily: 'Archivo', lineHeight: 1.1 }}>{recap.name ?? ''}</span>
            <span style={{ display: 'flex', fontSize: 16, letterSpacing: 2, color: D.faint, textTransform: 'uppercase' }}>
              Season analysis · {game.game} {game.years}
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
            <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo' }}>
              <span style={{ color: D.ink }}>FTC</span>
              <span style={{ color: D.red }}>Analytics</span>
            </span>
            <img src={`${origin}${game.logo}`} width={56} height={56} style={{ width: 56, height: 56, borderRadius: 10 }} />
          </div>
        </div>

        {/* Сводка: события, рекорд, и три масштаба OPR. */}
        <div style={{ display: 'flex', marginTop: 18 }}>
          <Block
            title={`${recap.eventsPlayed} events · ${recap.record.wins}-${recap.record.losses}-${recap.record.ties}`}
            aside={
              <span style={{ display: 'flex', fontSize: 16, fontFamily: 'Archivo', color: D.win }}>
                {recap.winRate !== null ? `${Math.round(recap.winRate * 100)}% win` : '--'}
              </span>
            }
          >
            <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', flexDirection: 'column' }}>
                <span style={{ display: 'flex', fontSize: 44, fontFamily: 'Archivo', color: D.red, lineHeight: 1 }}>
                  {num(stats?.opr ?? null, 0)}
                </span>
                <span style={{ display: 'flex', fontSize: 14, letterSpacing: 1, color: D.faint, textTransform: 'uppercase' }}>npOPR</span>
              </div>
              <div style={{ display: 'flex', gap: 28 }}>
                <RankBlock label="World" rank={stats?.worldRank ?? null} total={stats?.worldTotal ?? null} hero />
                {stats?.countryRank && <RankBlock label={recap.country ?? 'Country'} rank={stats.countryRank} total={stats.countryTotal} />}
                {(recap.regionStanding?.rank ?? stats?.regionRank) && (
                  <RankBlock
                    label={recap.state ?? 'Region'}
                    rank={recap.regionStanding?.rank ?? stats?.regionRank ?? null}
                    total={recap.regionStanding?.total ?? stats?.regionTotal ?? null}
                  />
                )}
              </div>
            </div>
            <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap' }}>
              <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                {num(stats?.auto ?? null, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>auOPR</span>
              </span>
              <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                {num(stats?.teleop ?? null, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>teOPR</span>
              </span>
              <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                {num(recap.bestMatch, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>best match</span>
              </span>
              <span style={{ display: 'flex', fontSize: 15, color: D.ink }}>
                {num(recap.totalPoints, 0)} <span style={{ color: D.muted, marginLeft: 5 }}>total points</span>
              </span>
            </div>
          </Block>
        </div>

        {/* Турнир с лучшим OPR и лучший по месту -- то, что было на живой
            карточке сайта (`SeasonRecapCard.tsx`'s `EventTiles`), а в PNG
            отсутствовало вовсе. */}
        {(recap.bestEvent || bestRanked) && (
          <div style={{ display: 'flex', gap: 14, marginTop: 14 }}>
            <EventTile label="Highest OPR event" event={recap.bestEvent} mode="opr" />
            <EventTile label="Best event" event={bestRanked} mode="rank" />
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
              sub={recap.bestPartner ? `avg ${num(recap.bestPartner.averageScore, 0)} · ${recap.bestPartner.matches} matches` : null}
            />
            <PartnerBlock
              title="Most matches together"
              teamNumber={recap.mostPlayedWith?.teamNumber ?? null}
              name={recap.mostPlayedWith?.name ?? null}
              avatar={recap.mostPlayedWith ? avatars.get(recap.mostPlayedWith.teamNumber) : undefined}
              sub={recap.mostPlayedWith ? `${recap.mostPlayedWith.matches} matches · ${recap.mostPlayedWith.wins} wins` : null}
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
                      <span style={{ display: 'flex', fontSize: 18, fontFamily: 'Archivo', color: best ? D.red : D.ink }}>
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
                            background: best ? D.red : '#3a3a3a',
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
                      <span style={{ display: 'flex', fontSize: 12, color: D.faint }}>{point.date ? point.date.slice(5) : ''}</span>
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

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 'auto', paddingTop: 18 }}>
          <div style={{ display: 'flex', width: '100%', height: 2, background: D.line }} />
          <span style={{ display: 'flex', fontSize: 20, fontFamily: 'Archivo', color: D.faint, marginTop: 14 }}>
            every FTC team and event at ftcanalytics.kz
          </span>
        </div>
      </div>
    ),
    {
      width: POST_W,
      height: POST_H,
      fonts,
      headers: {
        'Cache-Control': 'no-store',
        'Content-Disposition': `attachment; filename="${filename}"`,
      },
    },
  );
}
