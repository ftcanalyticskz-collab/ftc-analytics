import snapshot from '@/data/team-social.json';

/**
 * A team's social presence and its photo, beyond what FIRST publishes.
 *
 * FIRST publishes a single `website` field, empty for most teams, and its API
 * has no avatar endpoint at all -- so a profile built only on official data
 * shows no way to find the team and no picture of it. The community list that
 * does carry both lives behind routes that answer 403 to datacenter addresses,
 * which is why this is a snapshot taken by `scripts/fetch-team-social.mjs`
 * rather than a live lookup: the deployed site cannot read that source however
 * it asks, and a link that silently never appears is worse than one that is
 * plainly as old as the file.
 *
 * Only what the snapshot holds is shown. No handle is guessed from a team's
 * name, and a team with none gets no link rather than a dead one.
 */

export interface TeamSocial {
  /** Instagram handle without the `@`, when one is published. */
  instagram: string | null;
  /** The team's photo, official avatar or community photo, when there is one. */
  photo: string | null;
}

interface Snapshot {
  takenAt: string;
  source: string;
  handles: Record<string, string>;
  photos: Record<string, string>;
}

const data = snapshot as Snapshot;

/** When the snapshot was taken, for the note under the links. */
export const socialTakenAt = data.takenAt;

export function getTeamSocial(teamNumber: number): TeamSocial {
  const key = String(teamNumber);
  return {
    instagram: data.handles[key] ?? null,
    photo: data.photos[key] ?? null,
  };
}

/** The team's photo URL, or nothing. Used by the avatar route. */
export function teamPhotoUrl(teamNumber: number): string | null {
  return data.photos[String(teamNumber)] ?? null;
}

export function instagramUrl(handle: string): string {
  return `https://www.instagram.com/${encodeURIComponent(handle)}/`;
}
