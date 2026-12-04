import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { teamPhotoUrl } from './social';

/** Same lookup `/api/avatar` uses to serve a team's tile, kept here so the
 * profile page can ask "does this team have a real logo?" without pulling in
 * a route module. */
const LOGO_TYPES = ['png', 'jpg', 'jpeg', 'webp', 'svg', 'gif'];

export const LOGO_DIRS: string[][] = [
  ['public', 'team-logos'],
  ['avatar', '2026_all_active'],
  ['avatar', 'ftsee_2026_1-6900'],
  ['avatar', 'ftsee_2026_10000-30000'],
  ['avatar', 'avatar kz'],
  ['avatar', '2026_other'],
  ['avatar', 'avatar'],
  ['avatar', 'first'],
];

async function hasLocalLogo(teamNumber: number): Promise<boolean> {
  for (const dir of LOGO_DIRS) {
    for (const extension of LOGO_TYPES) {
      try {
        const body = await readFile(join(process.cwd(), ...dir, `${teamNumber}.${extension}`));
        if (body.byteLength > 0) return true;
      } catch {
        // not this file
      }
    }
  }
  return false;
}

export const PLACEHOLDER_MD5 = 'dcdbce5d170fd64c68318821c64ad704';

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
    return createHash('md5').update(Buffer.from(body)).digest('hex') !== PLACEHOLDER_MD5;
  } catch {
    return false;
  }
}

/** Whether `/api/avatar/{team}` would answer with a real picture rather than
 * falling back to the FIRST-mark placeholder. */
export async function hasRealLogo(teamNumber: number): Promise<boolean> {
  return (await hasLocalLogo(teamNumber)) || (await hasCommunityPhoto(teamNumber));
}
