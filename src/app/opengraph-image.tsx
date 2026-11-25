import { ImageResponse } from 'next/og';
import { siteHost } from '@/lib/site';

/**
 * The card that appears when someone pastes the link.
 *
 * Drawn here rather than shipped as a PNG: the name, the season and the
 * figures that matter are text, so they stay sharp at any scale and can be
 * changed in a line. 1200x630 is what Telegram, WhatsApp, Instagram and
 * every link preview crop from.
 */
export const alt = 'FTC Analytics — every FIRST Tech Challenge team, event and match';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default async function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          background: '#05060a',
          padding: '64px 72px',
          position: 'relative',
        }}
      >
        {/* A single wash of the accent, bottom-left, so the card is not a
            black rectangle in a feed of black rectangles. */}
        <div
          style={{
            position: 'absolute',
            left: -160,
            bottom: -220,
            width: 620,
            height: 620,
            borderRadius: 620,
            background: '#e01b2e',
            opacity: 0.16,
            display: 'flex',
          }}
        />

        <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
          {/* Знак сайта -- тот же, что в шапке и в аватаре, геометрия из
              `components/shell/Mark.tsx`. Раньше здесь стоял «атом» от
              старого логотипа: карточка ссылки была единственным местом, где
              у сайта был другой знак, и в ленте она выглядела чужой. */}
          <svg width="78" height="78" viewBox="0 0 100 100">
            <circle cx="42" cy="40" r="28" fill="none" stroke="#e01b2e" strokeWidth="9" />
            <path d="M 62 60 L 86 84" stroke="#e01b2e" strokeWidth="13" strokeLinecap="round" />
            <path d="M 42 5 L 42 19" stroke="#e01b2e" strokeWidth="7" strokeLinecap="round" />
            <path d="M 42 61 L 42 75" stroke="#e01b2e" strokeWidth="7" strokeLinecap="round" />
            <path d="M 7 40 L 21 40" stroke="#e01b2e" strokeWidth="7" strokeLinecap="round" />
            <path d="M 63 40 L 77 40" stroke="#e01b2e" strokeWidth="7" strokeLinecap="round" />
          </svg>

          <div style={{ display: 'flex', fontSize: 46, fontWeight: 800, letterSpacing: 4 }}>
            <span style={{ color: '#f4f4f6' }}>FTC&nbsp;</span>
            <span style={{ color: '#e01b2e' }}>ANALYTICS</span>
          </div>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
          <div style={{ display: 'flex', fontSize: 64, fontWeight: 700, color: '#f4f4f6', lineHeight: 1.1 }}>
            Every team, event and match
          </div>
          <div style={{ display: 'flex', fontSize: 30, color: '#9aa0ab' }}>
            FIRST Tech Challenge, from the official sources
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', gap: 44 }}>
            {[
              ['Teams', '4,500+'],
              ['Events', '1,500+'],
              ['Season', 'BioBuzz 2026-27'],
            ].map(([label, value]) => (
              <div key={label} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <span style={{ fontSize: 20, letterSpacing: 3, color: '#6c7280', textTransform: 'uppercase' }}>
                  {label}
                </span>
                <span style={{ fontSize: 32, fontWeight: 700, color: '#f4f4f6' }}>{value}</span>
              </div>
            ))}
          </div>

          <div style={{ display: 'flex', fontSize: 26, fontWeight: 600, color: '#e01b2e' }}>
            {siteHost()}
          </div>
        </div>
      </div>
    ),
    size,
  );
}
