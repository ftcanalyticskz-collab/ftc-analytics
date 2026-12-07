import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { teamPhotoUrl } from './social';

/** Same lookup `/api/avatar` uses to serve a team's tile, kept here so the
 * profile page can ask "does this team have a real logo?" without pulling in
 * a route module. */
const LOGO_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'];

/**
 * A rival site's own caches are deliberately left out here -- every variant of
 * that folder, however it gets renamed or re-sorted by country on disk.
 *
 * Their data was purged from this project at the author's request and is not
 * to come back as a source. Only `public/team-logos` -- files this project
 * put there itself, one at a time, each one checked -- is ever read.
 */
export const LOGO_DIRS: string[][] = [['public', 'team-logos']];

/**
 * FIRST's own avatar creator hands out the same stock image to any team that
 * never customised one -- one of them turned up on 258 unrelated teams in a
 * single local dump. Real as a file, but not a team's logo, so it is treated
 * the same as the single-image placeholder below.
 */
export const GENERIC_AVATAR_MD5 = new Set([
  'dcdbce5d170fd64c68318821c64ad704',
  'cc80feae437907dfa1813e34038bf71c',
  '6830eac44d420461df269bcc11de8fb0',
]);

async function hasLocalLogo(teamNumber: number): Promise<boolean> {
  for (const dir of LOGO_DIRS) {
    for (const extension of LOGO_TYPES) {
      try {
        const body = await readFile(join(process.cwd(), ...dir, `${teamNumber}.${extension}`));
        if (body.byteLength === 0) continue;
        if (GENERIC_AVATAR_MD5.has(createHash('md5').update(body).digest('hex'))) continue;
        return true;
      } catch {
        // not this file
      }
    }
  }
  return false;
}

async function hasCommunityPhoto(teamNumber: number): Promise<boolean> {
  const url = teamPhotoUrl(teamNumber);
  if (!url) return false;

  try {
    const response = await fetch(url, {
      headers: { Accept: 'image/*' },
      next: { revalidate: 60 * 60 * 24 * 7 },
      signal: AbortSignal.timeout(4000),
    } as RequestInit);

    if (!response.ok) return false;
    const type = response.headers.get('content-type') ?? '';
    if (!type.startsWith('image/')) return false;

    const body = await response.arrayBuffer();
    if (body.byteLength === 0) return false;
    return !GENERIC_AVATAR_MD5.has(createHash('md5').update(Buffer.from(body)).digest('hex'));
  } catch {
    return false;
  }
}

/** Whether `/api/avatar/{team}` would answer with a real picture rather than
 * falling back to the FIRST-mark placeholder. */
export async function hasRealLogo(teamNumber: number): Promise<boolean> {
  return (await hasLocalLogo(teamNumber)) || (await hasCommunityPhoto(teamNumber));
}
