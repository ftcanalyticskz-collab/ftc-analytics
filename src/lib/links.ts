/**
 * The link a team published with FIRST.
 *
 * Teams register one link, and for many of them that link *is* their Instagram
 * or YouTube channel. The platform is read from the URL so it can be labelled
 * for what it is instead of a flat "website". Nothing is guessed: a team that
 * registered no link gets no link, never a search URL built from its name.
 */

export type LinkKind =
  | 'instagram'
  | 'youtube'
  | 'facebook'
  | 'x'
  | 'tiktok'
  | 'github'
  | 'discord'
  | 'linkedin'
  | 'site';

export interface TeamLink {
  url: string;
  kind: LinkKind;
  /** Platform name, or the bare host for an ordinary site. */
  label: string;
  icon: string;
}

const PLATFORMS: { match: RegExp; kind: LinkKind; label: string; icon: string }[] = [
  { match: /(^|\.)instagram\.com$/, kind: 'instagram', label: 'Instagram', icon: '\u{1F4F7}' },
  { match: /(^|\.)(youtube\.com|youtu\.be)$/, kind: 'youtube', label: 'YouTube', icon: '\u{1F4FA}' },
  { match: /(^|\.)(facebook\.com|fb\.com)$/, kind: 'facebook', label: 'Facebook', icon: '\u{1F465}' },
  { match: /(^|\.)(twitter\.com|x\.com)$/, kind: 'x', label: 'X', icon: '\u{1F426}' },
  { match: /(^|\.)tiktok\.com$/, kind: 'tiktok', label: 'TikTok', icon: '\u{1F3B5}' },
  { match: /(^|\.)github\.(com|io)$/, kind: 'github', label: 'GitHub', icon: '\u{1F4BB}' },
  { match: /(^|\.)(discord\.gg|discord\.com)$/, kind: 'discord', label: 'Discord', icon: '\u{1F4AC}' },
  { match: /(^|\.)linkedin\.com$/, kind: 'linkedin', label: 'LinkedIn', icon: '\u{1F4BC}' },
];

export function classifyLink(raw: string | null | undefined): TeamLink | null {
  if (!raw) return null;

  // Teams sometimes register a bare host, which is not a parseable URL.
  const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  // Only web links are worth rendering as a link at all.
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;

  const host = parsed.hostname.replace(/^www\./, '').toLowerCase();
  const platform = PLATFORMS.find((entry) => entry.match.test(host));

  return {
    url: parsed.toString(),
    kind: platform?.kind ?? 'site',
    label: platform?.label ?? host,
    icon: platform?.icon ?? '\u{1F517}',
  };
}

/** What to show as the link's text: `@handle` for a social account, else the host. */
export function linkHandle(link: TeamLink): string {
  if (link.kind === 'site') return link.label;

  const segment = new URL(link.url).pathname.split('/').filter(Boolean)[0];
  if (!segment) return link.label;
  return segment.startsWith('@') ? segment : `@${segment}`;
}
