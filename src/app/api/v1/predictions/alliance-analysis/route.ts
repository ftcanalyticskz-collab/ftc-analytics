import { NextResponse } from 'next/server';
import { isKnownSeason } from '@/lib/seasons';
import { simulate } from '@/lib/simulator';

/**
 * The whole alliance analysis for four teams, as data.
 *
 * The page renders this, and so can anything else: the figures, the factors
 * behind them, what the partners have done together and what could still make
 * the forecast wrong -- all of it measured, none of it phrased, so a caller in
 * any language can say it its own way.
 */
export const dynamic = 'force-dynamic';

function parseTeams(raw: string | null): number[] {
  return (raw ?? '')
    .split(',')
    .map((part) => Number.parseInt(part.trim(), 10))
    .filter((team) => Number.isInteger(team) && team > 0 && team <= 99999)
    .slice(0, 2);
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const season = Number.parseInt(url.searchParams.get('season') ?? '', 10);
  const red = parseTeams(url.searchParams.get('red'));
  const blue = parseTeams(url.searchParams.get('blue'));

  if (!Number.isFinite(season) || !isKnownSeason(season)) {
    return NextResponse.json({ error: 'Unknown season.' }, { status: 400 });
  }
  if (red.length === 0 || blue.length === 0) {
    return NextResponse.json({ error: 'Pick a team on each alliance.' }, { status: 400 });
  }

  const result = await simulate(season, red, blue);
  if (!result) return NextResponse.json({ error: 'No season data for these teams.' }, { status: 404 });

  const side = (alliance: typeof result.red) => ({
    teams: alliance.teams.map((team) => ({
      number: team.number,
      name: team.name,
      country: team.country,
      opr: team.opr.value,
      auto: team.auto.value,
      teleop: team.teleop.value,
      endgame: team.endgame.value,
      winRate: team.winRate,
      record: team.record,
      lastEvent: team.lastEvent,
    })),
    combinedOpr: alliance.opr,
    auto: alliance.auto,
    teleop: alliance.teleop,
    endgame: alliance.endgame,
    recentForm: alliance.form,
    scheduleStrength: alliance.schedule,
    expectedScore: { value: alliance.expected, low: alliance.low, high: alliance.high },
    winProbability: alliance.win,
    averageWinRate: average(alliance.teams.map((team) => team.winRate)),
    averageLastPlacement: average(alliance.teams.map((team) => team.lastEvent?.rank ?? null)),
  });

  return NextResponse.json({
    season,
    predictedWinner: result.favoured,
    winProbability: { red: result.red.win, blue: result.blue.win },
    confidence: result.analysis.confidence,
    confidenceScore: result.analysis.confidenceScore,
    marginError: result.spread,
    sampleMatches: result.sample,
    red: side(result.red),
    blue: side(result.blue),
    keyFactors: result.analysis.factors,
    highlights: result.analysis.highlights,
    chemistry: result.analysis.chemistry,
    riskFactors: result.analysis.risks,
    missing: result.missing,
  });
}

function average(values: (number | null)[]): number | null {
  const usable = values.filter((value): value is number => typeof value === 'number');
  return usable.length > 0 ? usable.reduce((sum, value) => sum + value, 0) / usable.length : null;
}
