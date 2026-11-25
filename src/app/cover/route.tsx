import { ImageResponse } from 'next/og';
import { getLandingOverview } from '@/lib/landing';
import { CURRENT_SEASON, seasonLabel } from '@/lib/seasons';
import { siteHost } from '@/lib/site';

/**
 * The poster, for a post rather than a link preview.
 *
 * 1080x1350 is Instagram's 4:5 feed portrait -- the tallest crop it shows
 * without cutting, so it takes the most of the screen. Built from the live
 * season instead of typed in: the figures on it are the ones the site is
 * showing today, and the record named is the one actually standing.
 *
 * No FIRST marks are drawn here. The logo and the wordmark belong to FIRST,
 * and a redrawn copy on a team's poster is a trademark problem rather than a
 * design one -- so the only mark is ours.
 */
export const runtime = 'nodejs';
// The figures come from the live season, so this cannot be baked at build
// time -- the data layer refuses to be prerendered and the build fails.
export const dynamic = 'force-dynamic';

const W = 1080;
const H = 1350;

const INK = '#f4f4f6';
const DIM = '#8d93a0';
const FAINT = '#5d6474';
const RED = '#e01b2e';
const LINE = '#23262f';

/**
 * A display face, fetched once per render and cached by the platform.
 *
 * Satori needs the bytes of a real font: it cannot use a family name, and the
 * default sans has no weight heavy enough for a poster. If the fetch fails the
 * page still renders -- in the default face, which is ugly but is not an
 * error page.
 */
async function display(): Promise<ArrayBuffer | null> {
  try {
    const response = await fetch(
      // A static face, not a variable one: Satori reads the plain tables and
      // chokes on a variable TTF's.
      'https://raw.githubusercontent.com/google/fonts/main/ofl/anton/Anton-Regular.ttf',
      { cache: 'force-cache' },
    );
    if (!response.ok) return null;
    return await response.arrayBuffer();
  } catch {
    return null;
  }
}

function num(value: number | null): string {
  return value === null ? '--' : value.toLocaleString('en-US');
}

export async function GET() {
  const [font, overview] = await Promise.all([display(), getLandingOverview(CURRENT_SEASON)]);

  const record = overview.records.find((entry) => entry.key === 'np') ?? overview.records[0] ?? null;
  const upcoming = overview.upcomingEvents.slice(0, 3);
  const season = seasonLabel(CURRENT_SEASON);

  const tiles: [string, string, string][] = [
    ['Active teams', num(overview.activeTeams), RED],
    ['Events', num(overview.eventsTotal), INK],
    ['Matches played', num(overview.matchesPlayed), INK],
    ['Live now', String(overview.liveEvents.length), overview.liveEvents.length > 0 ? '#2fcf7a' : INK],
  ];

  return new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          display: 'flex',
          flexDirection: 'column',
          background: '#05060a',
          position: 'relative',
          fontFamily: font ? 'Anton' : undefined,
        }}
      >
        {/* Two washes of the accent and a floor glow: enough depth that the
            poster is not a black rectangle, without a photograph. */}
        <div
          style={{
            position: 'absolute',
            right: -300,
            top: -220,
            width: 900,
            height: 900,
            borderRadius: 900,
            background: RED,
            opacity: 0.17,
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: -260,
            top: 420,
            width: 700,
            height: 700,
            borderRadius: 700,
            background: RED,
            opacity: 0.09,
            display: 'flex',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            bottom: 0,
            width: W,
            height: 320,
            background: 'linear-gradient(to top, rgba(224,27,46,0.22), rgba(5,6,10,0))',
            display: 'flex',
          }}
        />

        {/* ------------------------------------------------------ masthead */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 18,
            paddingTop: 70,
          }}
        >
          <svg width="52" height="52" viewBox="0 0 48 48" fill="none">
            <g stroke={RED} strokeWidth="2.8">
              <ellipse cx="24" cy="24" rx="21" ry="8.5" />
              <ellipse cx="24" cy="24" rx="21" ry="8.5" transform="rotate(60 24 24)" />
              <ellipse cx="24" cy="24" rx="21" ry="8.5" transform="rotate(120 24 24)" />
            </g>
            <circle cx="24" cy="24" r="5.5" fill={RED} />
          </svg>
          <span style={{ fontSize: 26, letterSpacing: 10, color: DIM, textTransform: 'uppercase' }}>
            FIRST Tech Challenge
          </span>
        </div>

        {/* --------------------------------------------------------- title */}
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: 30 }}>
          <span style={{ fontSize: 150, fontWeight: 700, color: RED, letterSpacing: -2, lineHeight: 1 }}>
            FTC
          </span>
          <span
            style={{
              fontSize: 112,
              fontWeight: 700,
              color: INK,
              letterSpacing: 1,
              lineHeight: 1.05,
              marginTop: -6,
            }}
          >
            ANALYTICS
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 22, marginTop: 22 }}>
            <div style={{ display: 'flex', width: 90, height: 2, background: LINE }} />
            <span style={{ fontSize: 30, letterSpacing: 7, color: DIM, textTransform: 'uppercase' }}>
              {season}
            </span>
            <div style={{ display: 'flex', width: 90, height: 2, background: LINE }} />
          </div>
        </div>

        {/* ----------------------------------------------- the site itself */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            margin: '46px 58px 0',
            padding: 26,
            borderRadius: 22,
            border: `1px solid ${LINE}`,
            background: 'rgba(13,15,21,0.92)',
            boxShadow: '0 40px 90px rgba(0,0,0,0.55)',
            gap: 20,
          }}
        >
          <div style={{ display: 'flex', gap: 14 }}>
            {tiles.map(([label, value, tone]) => (
              <div
                key={label}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  flex: 1,
                  gap: 6,
                  padding: '16px 18px',
                  borderRadius: 14,
                  background: '#101219',
                  border: `1px solid ${LINE}`,
                }}
              >
                <span style={{ fontSize: 17, letterSpacing: 2, color: FAINT, textTransform: 'uppercase' }}>
                  {label}
                </span>
                <span style={{ fontSize: 38, fontWeight: 700, color: tone }}>{value}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', gap: 14 }}>
            {/* What is next, straight from the calendar. */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                flex: 1,
                gap: 12,
                padding: '18px 20px',
                borderRadius: 14,
                background: '#101219',
                border: `1px solid ${LINE}`,
              }}
            >
              <span style={{ fontSize: 17, letterSpacing: 2, color: FAINT, textTransform: 'uppercase' }}>
                Upcoming events
              </span>

              {upcoming.map((event) => (
                <div key={event.code} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div style={{ display: 'flex', width: 6, height: 6, borderRadius: 6, background: RED }} />
                  <span
                    style={{
                      fontSize: 22,
                      color: INK,
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                      maxWidth: 330,
                    }}
                  >
                    {event.name}
                  </span>
                </div>
              ))}
            </div>

            {/* The record the season is standing on. */}
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                width: 330,
                gap: 8,
                padding: '18px 20px',
                borderRadius: 14,
                background: '#101219',
                border: `1px solid ${LINE}`,
              }}
            >
              <span style={{ fontSize: 17, letterSpacing: 2, color: FAINT, textTransform: 'uppercase' }}>
                Season record
              </span>
              <span style={{ fontSize: 64, fontWeight: 700, color: RED, lineHeight: 1 }}>
                {record ? record.value : '--'}
              </span>
              <span
                style={{
                  fontSize: 19,
                  color: DIM,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {record?.label ?? ''}
              </span>
            </div>
          </div>
        </div>

        {/* What is on the site, named once. The card above shows the data;
            this says where the rest of it lives. */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'center',
            gap: 12,
            margin: '38px 58px 0',
          }}
        >
          {['Team rating', 'Events', 'Predictions', 'Season records', 'RoboGame guide', 'Favourites'].map(
            (item) => (
              <span
                key={item}
                style={{
                  display: 'flex',
                  padding: '10px 18px',
                  borderRadius: 999,
                  border: `1px solid ${LINE}`,
                  background: 'rgba(16,18,25,0.8)',
                  fontSize: 22,
                  letterSpacing: 2,
                  color: DIM,
                  textTransform: 'uppercase',
                }}
              >
                {item}
              </span>
            ),
          )}
        </div>

        {/* --------------------------------------------------------- foot */}
        <div
          style={{
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            gap: 16,
            marginTop: 'auto',
            paddingBottom: 56,
          }}
        >
          <span style={{ fontSize: 40, fontWeight: 700, color: INK, letterSpacing: 2 }}>
            {siteHost()}
          </span>

          <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
            <div style={{ display: 'flex', width: 70, height: 1, background: LINE }} />
            <span style={{ fontSize: 22, letterSpacing: 9, color: FAINT, textTransform: 'uppercase' }}>
              Celestial 32728
            </span>
            <div style={{ display: 'flex', width: 70, height: 1, background: LINE }} />
          </div>
        </div>
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: font
        ? [{ name: 'Anton', data: font, weight: 400, style: 'normal' }]
        : undefined,
    },
  );
}
