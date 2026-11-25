import { seasonInfo } from '@/lib/seasons';

/**
 * Season backdrop.
 *
 * Two layers. A starfield that drifts across every page -- team 32728 is
 * Celestial, and this is the site's own signature rather than the season's.
 * Tiny stars only, at several sizes, none of them glowing, drifting slowly
 * enough that the movement is noticed only if looked for --
 * and over it the season artwork: BioBuzz is a hive game, so a honeycomb field
 * with a few larger cells and a glow from the top corners. Drawn as inert SVG
 * and CSS behind everything: no images to load, no layout cost, and
 * `aria-hidden` so a screen reader never meets it.
 *
 * Kept deliberately faint. The brief was an atmosphere of the season on a
 * black page, not a red website -- every tone here stays low enough to read
 * as texture rather than colour: tiny stars of several sizes, nothing that
 * glows, and movement slow enough to be noticed only if looked for.
 */
/**
 * Stars as a repeating radial-gradient tile rather than hundreds of elements:
 * one painted layer the compositor can move on its own.
 */
const STARS_FAR = [
  'radial-gradient(1px 1px at 40px 60px, var(--star) 50%, transparent)',
  'radial-gradient(1.2px 1.2px at 170px 20px, var(--star) 50%, transparent)',
  'radial-gradient(0.9px 0.9px at 300px 120px, var(--star) 50%, transparent)',
  'radial-gradient(1.2px 1.2px at 90px 300px, var(--star) 50%, transparent)',
  'radial-gradient(1px 1px at 350px 330px, var(--star) 50%, transparent)',
  'radial-gradient(0.8px 0.8px at 230px 240px, var(--star) 50%, transparent)',
  'radial-gradient(1.1px 1.1px at 120px 150px, var(--star) 50%, transparent)',
  'radial-gradient(0.9px 0.9px at 270px 390px, var(--star) 50%, transparent)',
  'radial-gradient(1px 1px at 20px 210px, var(--star) 50%, transparent)',
  'radial-gradient(0.9px 0.9px at 390px 80px, var(--star) 50%, transparent)',
  'radial-gradient(1.1px 1.1px at 190px 350px, var(--star) 50%, transparent)',
  'radial-gradient(0.8px 0.8px at 330px 190px, var(--star) 50%, transparent)',
].join(', ');

/** The few brighter ones: a field of identical dots does not read as a sky. */
const STARS_NEAR = [
  'radial-gradient(1.6px 1.6px at 60px 40px, var(--star) 50%, transparent)',
  'radial-gradient(1.3px 1.3px at 200px 150px, var(--star) 50%, transparent)',
  'radial-gradient(1.7px 1.7px at 120px 220px, var(--star) 50%, transparent)',
  'radial-gradient(1.2px 1.2px at 240px 60px, var(--star) 50%, transparent)',
].join(', ');

/**
 * Where each shooting star starts, how long it takes and when it first goes.
 *
 * Durations are deliberately not multiples of one another: equal or related
 * periods would drift into step and the sky would start repeating visibly.
 */
const COMETS = [
  { left: '72%', top: '-4%', duration: '19s', delay: '0s' },
  { left: '96%', top: '8%', duration: '27s', delay: '7s' },
  { left: '58%', top: '-8%', duration: '34s', delay: '15s' },
  { left: '88%', top: '26%', duration: '23s', delay: '22s' },
  { left: '110%', top: '2%', duration: '41s', delay: '31s' },
];

export function SeasonBackdrop({ season }: { season: number }) {
  const info = seasonInfo(season);
  const isBioBuzz = info.game === 'BioBuzz';

  return (
    /**
     * Фон виден.
     *
     * Сначала он был приглушён втрое -- под плотную таблицу, чтобы узор не
     * спорил с цифрами. Но карточки теперь прозрачно-чёрные и сами
     * притемняют то, что под ними: рисунок читается в промежутках между
     * ними и не мешает там, где стоят числа. Глушить его больше незачем.
     */
    <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden" aria-hidden>
      {/* Two parallax layers drifting at different speeds, and things that
          cross the view on top of them. */}
      <div className="starfield" style={{ backgroundImage: STARS_FAR, backgroundSize: '420px 420px' }} />
      <div
        className="starfield starfield-near"
        style={{ backgroundImage: STARS_NEAR, backgroundSize: '260px 260px' }}
      />
      {/* Shooting stars.
          Five, each starting from its own corner of the sky with its own
          duration and delay, so they never arrive together or on a beat.
          Each is invisible for most of its cycle -- the sky is mostly still,
          which is what makes one crossing it worth noticing. */}
      {COMETS.map((comet, index) => (
        <span
          key={index}
          className="comet"
          style={{
            left: comet.left,
            top: comet.top,
            animationDuration: comet.duration,
            animationDelay: comet.delay,
          }}
        />
      ))}

      {/* And one rocket, about once a minute. */}
      <svg className="rocket h-7 w-7 text-crimson sm:h-9 sm:w-9" style={{ top: '62%' }} viewBox="0 0 24 24" fill="none">
        <path
          d="M12 2c3 2.4 4.6 6 4.6 9.6L12 16l-4.6-4.4C7.4 8 9 4.4 12 2Z"
          fill="currentColor"
          opacity="0.7"
        />
        <circle cx="12" cy="9" r="1.6" fill="var(--c-carbon, #111)" />
        <path d="M9.4 13 7 17l3-1Zm5.2 0L17 17l-3-1Z" fill="currentColor" opacity="0.55" />
        <path d="M11 17h2l-1 4Z" fill="currentColor" opacity="0.35" />
      </svg>

      {/* Warm glow in the corners, so the field is not one flat tone. */}
      <div
        className="absolute inset-0"
        style={{
          background:
            'radial-gradient(900px 480px at 12% -8%, rgba(255,77,77,0.035), transparent 64%), radial-gradient(760px 420px at 96% 4%, rgba(255,255,255,0.018), transparent 62%)',
        }}
      />

      {/* The honeycomb field itself. */}
      <svg className="comb-drift absolute -inset-8 h-[calc(100%+4rem)] w-[calc(100%+4rem)]" preserveAspectRatio="xMidYMid slice">
        <defs>
          <pattern id="combs" width="56" height="97" patternUnits="userSpaceOnUse" patternTransform="scale(1.15)">
            {/* Two offset hexagons tile into a seamless comb. */}
            <path
              d="M28 0 L56 16 L56 48 L28 64 L0 48 L0 16 Z"
              fill="none"
              stroke="rgba(255,77,77,0.1)"
              strokeWidth="1.2"
            />
            <path
              d="M0 48 L28 64 L28 97 L0 113 L-28 97 L-28 64 Z"
              fill="none"
              stroke="rgba(255,77,77,0.1)"
              strokeWidth="1.2"
            />
            <path
              d="M56 48 L84 64 L84 97 L56 113 L28 97 L28 64 Z"
              fill="none"
              stroke="rgba(255,77,77,0.1)"
              strokeWidth="1.2"
            />
          </pattern>

          <radialGradient id="combFade" cx="50%" cy="0%" r="95%">
            <stop offset="0%" stopColor="white" stopOpacity="0.95" />
            <stop offset="100%" stopColor="white" stopOpacity="0.35" />
          </radialGradient>

          <mask id="combMask">
            <rect width="100%" height="100%" fill="url(#combFade)" />
          </mask>
        </defs>

        <rect width="100%" height="100%" fill="url(#combs)" mask="url(#combMask)" />
      </svg>

      {isBioBuzz && (
        <>
          {/* A few filled cells, as on the season logo. */}
          <svg
            className="absolute -right-8 top-16 h-56 w-56 opacity-[0.16] sm:h-72 sm:w-72"
            viewBox="0 0 120 120"
            fill="none"
          >
            <path d="M60 6 L90 23 L90 57 L60 74 L30 57 L30 23 Z" fill="#ff4d4d" />
            <path d="M30 57 L60 74 L60 108 L30 125 L0 108 L0 74 Z" fill="#ff8080" opacity="0.65" />
            <path d="M90 57 L120 74 L120 108 L90 125 L60 108 L60 74 Z" fill="#ff4d4d" opacity="0.45" />
          </svg>

          <svg
            className="absolute -left-10 bottom-24 h-44 w-44 opacity-[0.14] sm:h-56 sm:w-56"
            viewBox="0 0 120 120"
            fill="none"
          >
            <path d="M60 6 L90 23 L90 57 L60 74 L30 57 L30 23 Z" fill="#ffffff" />
            <path d="M90 57 L120 74 L120 108 L90 125 L60 108 L60 74 Z" fill="#ff4d4d" opacity="0.6" />
          </svg>

          {/* Flight paths: the dashes a bee leaves on the season artwork. */}
          <svg className="absolute inset-x-0 top-0 h-full w-full opacity-[0.18]" viewBox="0 0 1200 800" fill="none">
            <path
              d="M-40 180 C 220 90, 420 300, 660 190 S 1080 60, 1260 150"
              stroke="#ff8080"
              strokeWidth="2"
              strokeDasharray="10 16"
              strokeLinecap="round"
            />
            <path
              d="M-40 620 C 260 540, 480 700, 760 600 S 1100 520, 1260 580"
              stroke="#ff4d4d"
              strokeWidth="2"
              strokeDasharray="8 18"
              strokeLinecap="round"
            />
          </svg>
        </>
      )}
    </div>
  );
}
