import { NextResponse } from 'next/server';
import { getEventPage } from '@/lib/event';
import { isKnownSeason } from '@/lib/seasons';
import { EventPredictor } from '@/lib/prediction';

/**
 * Does the forecast actually hold up?
 *
 * Runs the predictor over an event's completed matches and reports how often
 * the favoured alliance won, bucketed by how confident the forecast was. A
 * model whose 70% calls come in around 70% of the time is worth showing;
 * one whose 90% calls come in half the time is not, and this is how that gets
 * noticed rather than assumed.
 *
 * The predictor's spread is measured from the same matches, so this is a fit
 * check, not an out-of-sample test -- it catches a broken model, not a slightly
 * optimistic one.
 */
export const dynamic = 'force-dynamic';

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const season = Number.parseInt(url.searchParams.get('season') ?? '', 10);
  const code = url.searchParams.get('code') ?? '';

  if (!Number.isFinite(season) || !isKnownSeason(season) || !code) {
    return NextResponse.json({ error: 'Unknown event.' }, { status: 400 });
  }

  const page = await getEventPage(season, code).catch(() => null);
  if (!page) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });

  const predictor = new EventPredictor(page.teams, page.matches);
  const played = page.matches.filter(
    (match) => match.played && match.red.totalNoPenalty !== null && match.blue.totalNoPenalty !== null,
  );

  const buckets = new Map<string, { calls: number; hits: number }>();
  let scored = 0;
  let correct = 0;
  let absError = 0;

  for (const match of played) {
    const forecast = predictor.forecast(match);
    if (!forecast) continue;

    const actual = (match.red.totalNoPenalty ?? 0) - (match.blue.totalNoPenalty ?? 0);
    if (actual === 0) continue;

    const favouredRed = forecast.redWin >= 0.5;
    const hit = favouredRed === actual > 0;

    scored += 1;
    if (hit) correct += 1;
    absError += Math.abs(actual - forecast.margin);

    const chance = Math.max(forecast.redWin, forecast.blueWin);
    const band = `${Math.floor(chance * 10) * 10}%`;
    const bucket = buckets.get(band) ?? { calls: 0, hits: 0 };
    bucket.calls += 1;
    if (hit) bucket.hits += 1;
    buckets.set(band, bucket);
  }

  return NextResponse.json({
    event: page.event.name,
    playedMatches: played.length,
    scored,
    favouriteWon: scored > 0 ? Number((correct / scored).toFixed(3)) : null,
    meanAbsMarginError: scored > 0 ? Number((absError / scored).toFixed(1)) : null,
    spread: Number(predictor.spread.toFixed(1)),
    sample: predictor.sample,
    measured: predictor.measured,
    calibration: Object.fromEntries(
      [...buckets.entries()]
        .sort()
        .map(([band, bucket]) => [
          band,
          { calls: bucket.calls, won: Number((bucket.hits / bucket.calls).toFixed(2)) },
        ]),
    ),
  });
}
