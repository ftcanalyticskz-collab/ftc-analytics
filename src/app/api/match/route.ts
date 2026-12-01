import { NextResponse } from 'next/server';
import { getEventPage } from '@/lib/event';
import { isKnownSeason } from '@/lib/seasons';
import { phaseRows, rpFlags } from '@/lib/scoreRows';
import { EventPredictor } from '@/lib/prediction';
import type { MatchRecord } from '@/lib/types';

/**
 * One match's score, for the breakdown popup.
 *
 * The match already has a page of its own, which stays the shareable version.
 * This is for reading a score without leaving the list you are in -- the list
 * is the context, and losing it to look at one match and coming back is the
 * thing worth avoiding.
 *
 * A caller that knows the match key passes it; a caller that only knows the
 * number (a record board, which is given a match number and a level) passes
 * those instead, so both can open the same popup.
 */
export const dynamic = 'force-dynamic';

function normalizeLevel(level: string): string {
  const value = level.toLowerCase();
  if (value.startsWith('qual')) return 'qualification';
  if (value.startsWith('prac')) return 'practice';
  if (value.includes('final')) return 'final';
  return 'playoff';
}

export async function GET(request: Request): Promise<NextResponse> {
  const url = new URL(request.url);
  const season = Number.parseInt(url.searchParams.get('season') ?? '', 10);
  const code = url.searchParams.get('code') ?? '';
  const key = url.searchParams.get('key');
  const number = Number.parseInt(url.searchParams.get('number') ?? '', 10);
  const series = Number.parseInt(url.searchParams.get('series') ?? '', 10);
  const level = url.searchParams.get('level');

  if (!Number.isFinite(season) || !isKnownSeason(season) || !code) {
    return NextResponse.json({ error: 'Unknown match.' }, { status: 400 });
  }

  const page = await getEventPage(season, code).catch(() => null);
  if (!page) return NextResponse.json({ error: 'Event not found.' }, { status: 404 });

  let match: MatchRecord | undefined = key ? page.matches.find((entry) => entry.key === key) : undefined;

  if (!match && Number.isInteger(number)) {
    const wanted = level ? normalizeLevel(level) : null;
    const bracket = wanted !== null && wanted !== 'qualification' && wanted !== 'practice';

    /**
     * Every elimination match is published as number 1, so for a bracket match
     * the series is the identity -- asking by number alone returned the first
     * qualification match instead.
     */
    if (bracket && Number.isInteger(series) && series > 0) {
      match = page.matches.find((entry) => entry.level === wanted && entry.series === series);
      if (!match) match = page.matches.find((entry) => entry.series === series && entry.level !== 'qualification');
    }

    if (!match) {
      match = page.matches.find((entry) => entry.matchNumber === number && (!wanted || entry.level === wanted));
    }
    // A record board's level can disagree with the schedule's wording, so a
    // match found by number alone is better than none.
    if (!match && !bracket) match = page.matches.find((entry) => entry.matchNumber === number);
  }

  if (!match) return NextResponse.json({ error: 'Match not found.' }, { status: 404 });

  /**
   * Расчёт считается всегда, но означает разное.
   *
   * У несыгранного матча это прогноз и единственное, что о нём можно
   * сказать. У сыгранного -- не прогноз: модель видит и этот результат
   * тоже, так что это сводка «что о паре говорят цифры турнира». Рядом со
   * счётом она показывает, сошлось ли ожидаемое с тем, что вышло; диалог
   * подписывает её именно так и не выдаёт за предсказание.
   */
  const forecast = new EventPredictor(page.teams, page.matches).forecast(match);

  return NextResponse.json({
    key: match.key,
    label: match.label,
    level: match.level,
    played: match.played,
    forecast,
    eventName: page.event.name,
    scheduledAt: match.scheduledAt,
    red: summaryOf(match, 'red'),
    blue: summaryOf(match, 'blue'),
    rp: rpFlags(match.red.raw, match.blue.raw, match.red.total, match.blue.total),
    // Разбор по задачам -- та же таблица, что на странице матча: окно теперь
    // отвечает на «за что эти очки», не уводя со списка.
    rows: phaseRows(match.red.raw, match.blue.raw),
    participants: match.participants.map((entry) => ({
      teamNumber: entry.teamNumber,
      teamName: entry.teamName,
      country: entry.country,
      alliance: entry.alliance,
    })),
  });
}

function summaryOf(match: MatchRecord, alliance: 'red' | 'blue') {
  const side = alliance === 'red' ? match.red : match.blue;
  return {
    total: side.total,
    totalNoPenalty: side.totalNoPenalty,
    auto: side.auto,
    teleop: side.teleop,
    endgame: side.endgame,
    penalty: side.penalty,
    rankingPoints: side.rankingPoints,
  };
}
