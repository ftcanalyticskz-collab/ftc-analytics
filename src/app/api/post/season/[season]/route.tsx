import { ImageResponse } from 'next/og';
import { getLandingOverview } from '@/lib/landing';
import { getTeamRecords } from '@/lib/leaderboard';
import { getStory } from '@/lib/stories';
import { weekNow } from '@/lib/seasonWeeks';
import { recapFonts } from '@/lib/recapAssets';
import { C, POST_H, POST_W, PostFooter, PostFrame, PostHeader } from '@/lib/postChrome';

/**
 * Где сезон сейчас, картинкой 1080x1350.
 *
 * Сверху три крупные цифры -- столько, сколько читается с расстояния вытянутой
 * руки. Под ними сезон к сезону за семь лет: сколько команд играло и сколько
 * матчей сыграно.
 *
 * Здесь был блок «быстрее всего растут» по регионам, и его пришлось убрать.
 * Он врал сразу по двум причинам. Провайдер переименовал регионы между
 * сезонами -- Техас был одним кодом, стал четырьмя, -- и каждый новый код
 * читался как «+289 (new)». И само сравнение было неверным: команды с
 * результатом за десять недель этого сезона против полного прошлого, то есть
 * почти везде минус, и в список попадали только новые коды. Правильная
 * величина там -- регистрации на турниры, а такого счётчика провайдер не
 * отдаёт; подменять её результатами нельзя.
 *
 * Сезон к сезону считается собственными счётчиками провайдера
 * (`activeTeamsCount`, `matchesPlayedCount`): эти числа точны и сравнимы между
 * годами. Текущий сезон в таблице неполон -- он идёт, -- и подпись говорит об
 * этом прямо, иначе его строка читалась бы как спад.
 */
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Крупное число с подписью. */
function Figure({ value, label, note }: { value: string; label: string; note?: string }) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        flex: 1,
        padding: '18px 14px 15px',
        borderRadius: 18,
        background: C.card,
        border: '1px solid #ece6d0',
        boxShadow: '0 2px 5px rgba(0,0,0,0.10)',
      }}
    >
      <span style={{ fontSize: 64, fontFamily: 'Archivo', color: C.red, lineHeight: 1 }}>{value}</span>
      <span
        style={{ fontSize: 21, fontFamily: 'Archivo', color: C.ink, marginTop: 10, textAlign: 'center' }}
      >
        {label}
      </span>
      {note && (
        <span style={{ fontSize: 16, color: C.muted, marginTop: 3, textAlign: 'center' }}>{note}</span>
      )}
    </div>
  );
}

/** Строка таблицы «сезон к сезону»: год, полоса, команды, матчи. */
function SeasonRow({
  title,
  teams,
  matches,
  share,
  current,
}: {
  title: string;
  teams: number | null;
  matches: number | null;
  /** Доля от самого крупного сезона, 0-1. */
  share: number;
  current: boolean;
}) {
  const n = (value: number | null) => (value === null ? '--' : value.toLocaleString('en-US'));

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        gap: 14,
        padding: '15px 18px 15px 16px',
        borderRadius: 15,
        background: C.card,
        border: `1px solid ${current ? '#f0b9b9' : '#ece6d0'}`,
        boxShadow: '0 2px 4px rgba(0,0,0,0.09)',
      }}
    >
      <span style={{ fontSize: 29, fontFamily: 'Archivo', color: current ? C.red : C.ink, width: 142 }}>
        {title}
      </span>

      {/* Полоса длиной по числу команд: она и показывает рост. */}
      <div style={{ display: 'flex', flex: 1, alignItems: 'center' }}>
        <div
          style={{
            display: 'flex',
            height: 28,
            width: `${Math.round(Math.max(0.08, Math.min(1, share)) * 100)}%`,
            borderRadius: 6,
            background: current ? C.redBar : '#e2ddc9',
          }}
        />
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: 136 }}>
        <span style={{ fontSize: 30, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.05 }}>
          {n(teams)}
        </span>
        <span style={{ fontSize: 15, color: C.muted, lineHeight: 1.2 }}>teams</span>
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', width: 152 }}>
        <span style={{ fontSize: 30, fontFamily: 'Archivo', color: C.ink, lineHeight: 1.05 }}>
          {n(matches)}
        </span>
        <span style={{ fontSize: 15, color: C.muted, lineHeight: 1.2 }}>matches</span>
      </div>
    </div>
  );
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ season: string }> },
) {
  const { season: seasonParam } = await params;
  const season = Number.parseInt(seasonParam, 10);
  if (!Number.isInteger(season)) return new Response('Bad request', { status: 400 });

  const [fonts, overview, ranked, scale] = await Promise.all([
    recapFonts(),
    getLandingOverview(season),
    getTeamRecords({ season, page: 1 }).catch(() => null),
    getStory('season-scale', season).catch(() => null),
  ]);

  if (overview.activeTeams === null && !scale) {
    return new Response('No season data', { status: 404 });
  }

  const rows = (scale?.rows ?? []).slice(0, 8);
  const peak = Math.max(
    1,
    ...rows.map((row) => (typeof row.values.teams === 'number' ? row.values.teams : 0)),
  );

  const today = new Date();
  const week = weekNow(season, today);
  const dated = today.toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });

  const n = (value: number | null) => (value === null ? '--' : value.toLocaleString('en-US'));
  const total = overview.eventsTotal ?? 0;

  return new ImageResponse(
    (
      <PostFrame>
        <PostHeader
          title="Where are we in the"
          accent="season"
          week={week ? `Week ${week}` : 'Season'}
          date={dated}
        />

        <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
          <Figure
            value={n(overview.activeTeams)}
            label="Active teams worldwide"
            note="registered for this season"
          />
          <Figure
            value={n(ranked?.total ?? null)}
            label="Teams played so far"
            note="with a published result"
          />
          <Figure
            value={n(overview.eventsCompleted)}
            label="Events finished"
            note={total > 0 ? `of ${n(total)} scheduled` : undefined}
          />
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 22 }}>
          <span style={{ fontSize: 46, fontFamily: 'Archivo', color: C.onDark }}>SEASON BY SEASON</span>
          <span style={{ fontSize: 19, color: C.onDarkMuted, marginTop: 3 }}>
            active teams and matches played, from FIRST data
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 9, marginTop: 16 }}>
          {rows.map((row, index) => (
            <SeasonRow
              key={row.title}
              title={row.title}
              teams={typeof row.values.teams === 'number' ? row.values.teams : null}
              matches={typeof row.values.matches === 'number' ? row.values.matches : null}
              share={typeof row.values.teams === 'number' ? row.values.teams / peak : 0}
              current={index === 0}
            />
          ))}
        </div>

        {rows.length > 0 && (
          <div style={{ display: 'flex', justifyContent: 'center', marginTop: 10 }}>
            <span style={{ fontSize: 18, color: C.onDarkMuted }}>
              this season is still running, so its row is not final
            </span>
          </div>
        )}

        <PostFooter />
      </PostFrame>
    ),
    { width: POST_W, height: POST_H, fonts },
  );
}
