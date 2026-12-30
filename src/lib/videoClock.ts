/**
 * The second of a stream at which a match starts. No imports: `scripts/check-video-clock.ts` runs this file as it is.
 */

/** The match clock on screen starts this long after FIRST's actualStartTime. Read off streams from Oregon, Romania and the Netherlands. */
export const CLOCK_DELAY = 7.8;

/**
 * Computers at some events run fast or slow, and FIRST's times carry it. Seconds read off the video of 2026 events (an early, a middle
 * and a late match each), by season and event code; null: the gap jumps by 20 s or more during the day, so no match can be placed.
 * An admin's `#shift=` wins over this.
 * shortcut: read by eye, so a new event is trusted until somebody looks; measure automatically if events with a wrong clock become common.
 */
export const SHIFTS: Record<number, Record<string, number | null>> = {
  2025: { KZCMPJNB2: null },
  2026: {
    CAONKAQ: -6, CAONKIQ: -5, CAONNYQ: -2, CAONTOQ1: -3, NLBRN: 6, ROGAN: -2, ROPLM1: -2, USALORQ: -12, USCANOLOQ: -6, USILCCM2: 6,
    USMIWMM1: -2, USMOKSSTLNM1: -4, USMOKSSTLSM3: -38, USMOKSSWM2: -80, USOHCOHLT: -204, USOHNEOHM2: -3, USORPON: -34, USORRCM2: -3, USUTMIQ: -8,
    USAZGLQ1: null, USCALAESS4: null, USIALAVM5: null, USIALAVM8: null, USMOKSSTLMM4: null,
  },
};

/** Videos of one match, for events nobody streamed: the second at which the match clock starts, read off the video. By season, event and match key. */
export const CLIPS: Record<number, Record<string, Record<string, { v: string; s: number }>>> = {
  2026: {
    KZASQ1: { 'playoff:3:1': { v: 'IVA1bOSijks', s: 2 }, 'playoff:7:1': { v: 'vRGAlZFI4UI', s: 3 } },
    KZBUQ: { 'playoff:10:1': { v: '4rCRI_QJA-8', s: 4 } },
  },
};

/** Whether a video's title names this event: every word of the event's name but the general ones. FLL runs under the same names. */
export function titleNames(title: string, event: string): boolean {
  const words = (x: string) => x.toLowerCase().match(/[\p{L}\d]+/gu) ?? [];
  const has = new Set(words(title)), need = words(event).filter((w) => !/^(kazakhstan|first|division|\d{4})$/.test(w));
  return need.length > 0 && need.every((w) => has.has(w)) && !has.has('fll') && !has.has('lego');
}

export interface StreamVideo {
  /** When the broadcast went on air and off, in ms; null while it still runs. */
  start: number;
  end: number | null;
  /** Length of the recording in seconds. */
  length: number;
}

export function youtubeId(raw: string | null | undefined): string | null {
  let u: URL;
  try { u = new URL(raw ?? ''); } catch { return null; }
  const host = u.hostname.replace(/^(www|m)\./, '');
  if (host === 'youtu.be') return /^\/([\w-]{11})$/.exec(u.pathname)?.[1] ?? null;
  if (host !== 'youtube.com') return null;
  return /^\/(?:live|embed|shorts)\/([\w-]{11})$/.exec(u.pathname)?.[1] ?? /^[\w-]{11}$/.exec(u.searchParams.get('v') ?? '')?.[0] ?? null;
}

/** A correction in seconds the admin wrote at the end of the stream link: `#shift=-515`. */
export function streamShift(raw: string | null | undefined): number | null {
  const m = /#shift=(-?\d{1,5}(?:\.\d+)?)$/.exec(raw ?? '');
  return m ? Number(m[1]) : null;
}

/** FIRST writes the time on the event's own clock, without a zone. */
export function utcMs(local: string | null | undefined, zone: string | null | undefined): number | null {
  if (!local || !zone) return null;
  const wall = Date.parse(`${local.replace(/Z$/, '')}Z`);
  if (Number.isNaN(wall)) return null;
  try {
    const shown = new Intl.DateTimeFormat('en-CA', { timeZone: zone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' });
    const offset = (at: number) => {
      const p = Object.fromEntries(shown.formatToParts(at).map((x) => [x.type, x.value]));
      return Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second) - Math.floor(at / 1000) * 1000;
    };
    // The second pass settles the hours around a clock change.
    return wall - offset(wall - offset(wall));
  } catch { return null; }
}

/** `PT2H40M56S` in seconds. */
export function isoSeconds(text: string | null | undefined): number {
  const m = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(text ?? '');
  return m ? +(m[1] ?? 0) * 86400 + +(m[2] ?? 0) * 3600 + +(m[3] ?? 0) * 60 + +(m[4] ?? 0) : 0;
}

/**
 * Null when the match is not in this video, or when its place cannot be known: a recording shorter than its broadcast
 * was cut somewhere, and every match after the cut would open at the wrong one. An admin's shift says how to read it anyway.
 */
export function matchSecond(match: number | null, video: StreamVideo, shift: number | null = null): number | null {
  if (match == null || video.end == null || !video.length) return null;
  if (shift == null && Math.abs((video.end - video.start) / 1000 - video.length) > 30) return null;
  const at = (match - video.start) / 1000 + CLOCK_DELAY + (shift ?? 0);
  return at < 0 || at + 158 > video.length ? null : Math.round(at * 10) / 10;
}
