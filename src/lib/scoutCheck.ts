import { storedTeamRows } from './seasonStore';

export interface ScoutMismatch {
  teamNumber: number;
  ours: number;
  theirs: number;
  deltaPct: number;
}

const GRAPHQL_URL = process.env.FTC_SCOUT_GRAPHQL_URL ?? 'https://api.ftcscout.org/graphql';

/**
 * Сверка нашего мирового npOPR с тем, что считает FTC Scout по тем же матчам.
 *
 * Не замена нашему расчёту -- отдельный провайдер, который трогает те же
 * официальные результаты своим кодом, поэтому большое расхождение почти
 * наверняка говорит о баге на нашей стороне, а не о разнице во мнениях. Тот
 * же класс ошибки, что уже ловили у QUANT (`seasonStore.ts`), здесь виден по
 * числу, а не по жалобе в чате.
 *
 * Только верхушка рейтинга, а не всё: 5000+ команд запросом с полтысячей
 * псевдонимов -- один медленный и хрупкий HTTP-вызов, а разъехавшийся бага в
 * топе и так виден всем.
 */
export async function scoutMismatches(
  season: number,
  sampleSize = 60,
  thresholdPct = 0.15,
): Promise<ScoutMismatch[]> {
  const rows = await storedTeamRows(season, 'All');
  if (!rows) return [];

  const best = new Map<number, number>();
  for (const row of rows) {
    if (row.npOpr == null) continue;
    const current = best.get(row.teamNumber);
    if (current == null || row.npOpr > current) best.set(row.teamNumber, row.npOpr);
  }

  const sample = [...best.entries()].sort((a, b) => b[1] - a[1]).slice(0, sampleSize);
  if (sample.length === 0) return [];

  const query = `query {
    ${sample
      .map(([team], i) => `t${i}: teamByNumber(number: ${team}) { quickStats(season: ${season}) { tot { value } } }`)
      .join('\n')}
  }`;

  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query }),
  }).catch(() => null);
  if (!res?.ok) return [];

  const json: { data?: Record<string, { quickStats?: { tot?: { value?: number | null } | null } | null } | null> } =
    await res.json().catch(() => ({}));
  const data = json.data;
  if (!data) return [];

  const mismatches: ScoutMismatch[] = [];
  sample.forEach(([teamNumber, ours], i) => {
    const theirs = data[`t${i}`]?.quickStats?.tot?.value;
    if (typeof theirs !== 'number' || theirs <= 0) return;
    const deltaPct = Math.abs(ours - theirs) / theirs;
    if (deltaPct < thresholdPct) return;
    mismatches.push({
      teamNumber,
      ours: Math.round(ours * 10) / 10,
      theirs: Math.round(theirs * 10) / 10,
      deltaPct: Math.round(deltaPct * 1000) / 1000,
    });
  });

  return mismatches.sort((a, b) => b.deltaPct - a.deltaPct);
}
