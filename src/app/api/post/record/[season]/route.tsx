import { ImageResponse } from 'next/og';
import { getLandingOverview } from '@/lib/landing';
import { getTickets, ALL_REGIONS } from '@/lib/tickets';
import { weekOf } from '@/lib/seasonWeeks';
import { countryCode, flagSrc } from '@/lib/flags';
import { recapFonts, teamAvatars } from '@/lib/recapAssets';
import {
  Avatar,
  C,
  Eyebrow,
  POST_H,
  POST_W,
  PostFooter,
  PostFrame,
  PostHeader,
  cleanName,
  shortDate,
} from '@/lib/postChrome';

/**
 * Рекорд сезона картинкой, 1080x1350.
 *
 * Остальные посты -- списки: кто сильнее, что было крупнее. Здесь один факт,
 * и пост построен вокруг него: число во весь кадр, под ним кто его поставил,
 * против кого и где. Рекорд без соперника -- половина новости: 289 набраны
 * в матче, а не на тренировке, и вторая строка говорит, кому их набрали.
 *
 * Счёт -- без штрафов, как и на сайте: FTC ведёт рекорды на нём. Табло стоит
 * рядом мелко и только когда отличается -- иначе это то же число дважды.
 *
 * `?record=` выбирает, какой рекорд печатать (np, scoreboard, auto, tele,
 * endgame); по умолчанию -- тот же, что на странице рекордов.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Строка альянса: аватары, номера, имена. */
function Side({
  teams,
  avatars,
  score,
  origin,
  tone,
  ticketTeams,
}: {
  teams: { number: number; name: string | null; country: string | null }[];
  avatars: Map<number, string>;
  score: number | null;
  origin: string;
  tone: 'hero' | 'plain';
  /** Команды с местом на ростере Worlds -- текущем или прошлого сезона. */
  ticketTeams: Set<number>;
}) {
  const hero = tone === 'hero';
  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 18,
        width: '100%',
        padding: '24px 24px',
        borderRadius: 18,
        background: hero ? C.cardHi : C.card,
        border: `2px solid ${hero ? C.heroEdge : C.line}`,
      }}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1, overflow: 'hidden' }}>
        {teams.slice(0, 3).map((team) => (
          <div key={team.number} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar src={avatars.get(team.number)} size={46} />
            {team.country && countryCode(team.country) && (
              <img
                src={`${origin}${flagSrc(countryCode(team.country)!, 80)}`}
                width={30}
                height={22}
                style={{ borderRadius: 3 }}
              />
            )}
            <span style={{ display: 'flex', fontSize: 34, fontFamily: 'Archivo', color: hero ? C.ink : C.muted }}>
              {team.number}
            </span>
            <span style={{ display: 'flex', fontSize: 30, color: hero ? C.ink : C.muted }}>
              {cleanName(team.name, 18)}
            </span>
            {/* Тот же золотой значок, что и на странице команды: место на
                Worlds уже занято, текст здесь не поместится. */}
            {ticketTeams.has(team.number) && (
              <span style={{ display: 'flex', fontSize: 22, color: C.gold }}>★</span>
            )}
          </div>
        ))}
      </div>

      <span
        style={{
          display: 'flex',
          fontSize: 64,
          fontFamily: 'Archivo',
          color: hero ? C.red : C.faint,
        }}
      >
        {score ?? '--'}
      </span>
    </div>
  );
}

/** Одна величина разбивки: подпись сверху, число снизу. */
function Part({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 2,
        flex: 1,
        padding: '18px 0',
        borderRadius: 14,
        background: C.card,
        border: `2px solid ${C.line}`,
      }}
    >
      <span style={{ display: 'flex', fontSize: 19, color: C.faint, letterSpacing: 1.2 }}>{label}</span>
      <span style={{ display: 'flex', fontSize: 38, fontFamily: 'Archivo', color: C.ink }}>{value}</span>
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
  const want = url.searchParams.get('record') ?? 'np';
  /**
   * Старый рекорд и когда он продержался -- сайт его историю не хранит,
   * поэтому оба передаются снаружи, а не читаются сами: без них строки просто
   * нет, а не придуманного числа.
   */
  const prevValue = Number.parseFloat(url.searchParams.get('prev') ?? '');
  const prevSince = url.searchParams.get('prevSince');

  const [fonts, overview, worldsTickets] = await Promise.all([
    recapFonts(),
    getLandingOverview(season),
    getTickets(season, ALL_REGIONS, 'worlds'),
  ]);
  const record = overview.records.find((entry) => entry.key === want) ?? overview.records[0] ?? null;
  if (!record) return new Response('No record yet', { status: 404 });

  /**
   * Секвенция та же, что на странице Tickets -- кто уже занял место, а не
   * только опубликованный ростер: ростер выходит позже, а место известно
   * сразу по очкам продвижения.
   */
  const ticketTeams = new Set(
    worldsTickets.rows.flatMap((row) => (row.teamNumber !== null ? [row.teamNumber] : [])),
  );

  const avatars = await teamAvatars(
    [...record.teams, ...record.opponents].map((team) => team.number),
    origin,
  );

  const country = record.teams[0]?.country ?? null;
  const code = countryCode(country);
  /**
   * Подпись матча -- как на сайте: в плей-офф номер у всех матчей единица,
   * а различает их позиция в сетке, поэтому там печатается она.
   */
  const playoff = (record.level ?? '').toUpperCase().includes('PLAYOFF');
  const matchLabel = playoff ? `P${record.series}` : `Q${record.matchNumber}`;

  const week = weekOf(season, record.date);

  /** Табло показываем только когда оно спорит с заработанным. */
  const scoreboard =
    record.matchTotal !== null && record.matchTotal !== record.value ? record.matchTotal : null;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="World record"
          week={week ? `Week ${week}` : undefined}
          date={shortDate(record.date)}
          flag={code ? `${origin}${flagSrc(code, 80)}` : undefined}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 28, marginTop: 30 }}>
          <div
            style={{
              display: 'flex',
              alignSelf: 'flex-start',
              alignItems: 'center',
              gap: 10,
              padding: '10px 20px',
              borderRadius: 999,
              background: C.red,
            }}
          >
            <span style={{ display: 'flex', fontSize: 22, fontFamily: 'Archivo', letterSpacing: 1.5, color: '#fff' }}>
              🚨 NEW WORLD RECORD
            </span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            {/* Подпись английская, как вся обвязка поста: `record.label`
                приходит из словаря сайта и смешивал два языка в одном кадре. */}
            <Eyebrow>{record.scope === 'scoreboard' ? 'Highest match score' : 'Highest match score — no penalties'}</Eyebrow>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 18 }}>
              <span style={{ display: 'flex', fontSize: 230, fontFamily: 'Archivo', color: C.red }}>
                {record.value}
              </span>
              {scoreboard !== null && (
                <span style={{ display: 'flex', fontSize: 30, color: C.muted }}>
                  {scoreboard} on the scoreboard
                </span>
              )}
            </div>
            {Number.isFinite(prevValue) && (
              <span style={{ display: 'flex', fontSize: 24, color: C.muted }}>
                {'+'}
                {Math.round((record.value - prevValue) * 10) / 10} over the old record of {prevValue}
                {prevSince ? ` (since ${shortDate(prevSince)})` : ''}
              </span>
            )}
          </div>

          <Side
            teams={record.teams}
            avatars={avatars}
            score={record.value}
            origin={origin}
            tone="hero"
            ticketTeams={ticketTeams}
          />

          <span
            style={{
              display: 'flex',
              alignSelf: 'center',
              fontSize: 24,
              fontFamily: 'Archivo',
              letterSpacing: 3,
              color: C.faint,
            }}
          >
            VS
          </span>

          <Side
            teams={record.opponents}
            avatars={avatars}
            score={record.opponentTotal}
            origin={origin}
            tone="plain"
            ticketTeams={ticketTeams}
          />

          {(record.auto !== null || record.teleop !== null) && (
            <div style={{ display: 'flex', gap: 14 }}>
              {record.auto !== null && <Part label="AUTO" value={String(record.auto)} />}
              {record.teleop !== null && <Part label="TELEOP" value={String(record.teleop)} />}
              <Part label="MATCH" value={matchLabel} />
            </div>
          )}

          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <span style={{ display: 'flex', fontSize: 34, fontFamily: 'Archivo', color: C.ink }}>
              {cleanName(record.eventName, 40)}
            </span>
            <span style={{ display: 'flex', fontSize: 24, color: C.muted }}>
              {[record.eventPlace, shortDate(record.date)].filter(Boolean).join(' • ')}
            </span>
          </div>
        </div>

        <PostFooter note="Scores without penalties — the figure FTC keeps records on" />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
