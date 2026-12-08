import { cached } from './cache';
import { config } from './config';

export interface OfficialAdvancement {
  /** New slots this event grants -- the highest "# Advanced" number on the page. */
  slots: number;
  /** Teams marked "already advanced" on the official report. */
  alreadyAdvanced: Set<number>;
}

/**
 * The official Advancement Report, read straight from ftc-events.firstinspires.org.
 *
 * FIRST's API has no endpoint for this: how many slots an event is allocated,
 * and who already took one at an earlier event, is a Program Delivery
 * Partner's call that only the website's own report publishes. Our own
 * recompute (`advancedAlready.ts`) assumed a universal default of four and
 * needed an admin to type in the real number per event -- most never got one,
 * and the default is wrong for plenty of events (St. Catharines Qualifier
 * 2026 grants three, not four). Reading the report FIRST itself already
 * computed is the one answer that can't disagree with it.
 */
export async function getOfficialAdvancement(season: number, code: string): Promise<OfficialAdvancement | null> {
  const key = `officialAdvance:${season}:${code}`;

  return cached(key, config.ttl.static, async () => {
    let html: string;
    try {
      const res = await fetch(`https://ftc-events.firstinspires.org/${season}/${code}/advancementpoints`, {
        headers: { 'User-Agent': 'Mozilla/5.0' },
      });
      if (!res.ok) return null;
      html = await res.text();
    } catch {
      return null;
    }

    const table = html.match(/id="advancementPointsTable"[\s\S]*?<tbody>([\s\S]*?)<\/tbody>/)?.[1];
    if (!table) return null;

    const alreadyAdvanced = new Set<number>();
    let slots = 0;

    for (const row of table.split('<tr>').slice(1)) {
      const teamNumber = Number(row.match(/\/team\/(\d+)/)?.[1]);
      if (!Number.isInteger(teamNumber)) continue;

      if (/\(already advanced\)/i.test(row)) {
        alreadyAdvanced.add(teamNumber);
        continue;
      }

      const cells = [...row.matchAll(/class="d-none d-sm-table-cell">\s*([^<]*?)\s*<\/td>/g)].map((m) => m[1]);
      const advancedNumber = Number(cells[cells.length - 1]);
      if (Number.isInteger(advancedNumber) && advancedNumber > 0) {
        slots = Math.max(slots, advancedNumber);
      }
    }

    if (slots === 0 && alreadyAdvanced.size === 0) return null;
    return { slots: slots || 4, alreadyAdvanced };
  });
}
