import { NextResponse } from 'next/server';
import { extractText, parseSchedule, reconcile } from '@/lib/ocr/parse';
import { getEventPage } from '@/lib/event';
import { getTeamPage } from '@/lib/team';
import { persist } from '@/lib/db';
import { CURRENT_SEASON } from '@/lib/seasons';

export const dynamic = 'force-dynamic';
// OCR on a full-page schedule image can take a while on a cold worker.
export const maxDuration = 120;

const ACCEPTED = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/webp',
  'application/pdf',
  'text/plain',
  'text/csv',
]);

const MAX_BYTES = 12 * 1024 * 1024;

/**
 * Upload -> OCR -> parse -> team detection -> cross-check against the official
 * schedule.
 *
 * The cross-check is the point: a photographed sheet is not trustworthy on its
 * own, and comparing it against the published schedule turns it into either a
 * confirmation or a specific, located disagreement.
 */
export async function POST(request: Request): Promise<NextResponse> {
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'Send the file as multipart/form-data under the field name "file".' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'No file received. Attach a PNG, JPG, WEBP or PDF schedule.' }, { status: 400 });
  }

  const mimeType = file.type || 'application/octet-stream';
  if (!ACCEPTED.has(mimeType)) {
    return NextResponse.json({ error: `Unsupported file type "${mimeType}".` }, { status: 415 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: `File is ${(file.size / 1024 / 1024).toFixed(1)} MB; the limit is 12 MB.` }, { status: 413 });
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const { text, engine, warnings } = await extractText(buffer, mimeType);
  const parsed = parseSchedule(text, engine, warnings);

  const teamHint = Number.parseInt(String(form.get('team') ?? ''), 10);
  const teamNumber = Number.isFinite(teamHint) ? teamHint : parsed.detectedTeam;

  let reconciliation: ReturnType<typeof reconcile> = [];
  let eventCode: string | null = null;
  let eventName: string | null = null;
  let eventSeason: number | null = null;

  if (teamNumber) {
    try {
      const team = await getTeamPage(teamNumber, CURRENT_SEASON);
      const standing = team?.standing ?? null;

      if (standing) {
        eventCode = standing.event.code;
        eventName = standing.event.name;
        eventSeason = standing.event.season;

        const page = await getEventPage(standing.event.season, standing.event.code);
        const official = (page?.matches ?? [])
          .filter((match) => match.level === 'qualification')
          .map((match) => ({
            matchNumber: match.matchNumber,
            key: match.key,
            red: match.participants.filter((p) => p.alliance === 'red').map((p) => p.teamNumber),
            blue: match.participants.filter((p) => p.alliance === 'blue').map((p) => p.teamNumber),
          }));

        if (official.length > 0) reconciliation = reconcile(parsed, official);
      } else {
        parsed.warnings.push(`No event found for team ${teamNumber} to cross-check this schedule against.`);
      }
    } catch (error) {
      parsed.warnings.push(
        `Could not load the official schedule to cross-check the upload (${
          error instanceof Error ? error.message : 'unknown error'
        }).`,
      );
    }
  } else {
    parsed.warnings.push(
      'No team could be identified from the sheet. Enter a team number and upload again to cross-check it.',
    );
  }

  const uploadId = await persist('upload.save', async (db) => {
    if (teamNumber) {
      await db.team.upsert({
        where: { number: teamNumber },
        create: { number: teamNumber, name: `Team ${teamNumber}` },
        update: {},
      });
    }

    const eventRow =
      eventCode && eventSeason
        ? await db.event.findUnique({ where: { season_code: { season: eventSeason, code: eventCode } }, select: { id: true } })
        : null;

    const row = await db.uploadedSchedule.create({
      data: {
        teamNumber: teamNumber ?? null,
        eventId: eventRow?.id ?? null,
        fileName: file.name,
        mimeType,
        byteSize: file.size,
        engine: parsed.engine,
        rawText: parsed.rawText.slice(0, 20_000),
        confidence: parsed.confidence,
        status: parsed.matches.length ? 'parsed' : 'empty',
        warnings: parsed.warnings,
        parsedMatches: {
          create: parsed.matches.map((match) => ({
            matchNumber: match.matchNumber,
            field: match.field,
            timeLabel: match.timeLabel,
            redTeams: match.redTeams,
            blueTeams: match.blueTeams,
            confidence: match.confidence,
            matchedId: reconciliation.find((entry) => entry.matchNumber === match.matchNumber)?.matchedKey ?? null,
            rawLine: match.rawLine,
          })),
        },
      },
      select: { id: true },
    });

    return row.id;
  });

  const agreementCounts = reconciliation.reduce<Record<string, number>>((counts, entry) => {
    counts[entry.agreement] = (counts[entry.agreement] ?? 0) + 1;
    return counts;
  }, {});

  return NextResponse.json({
    uploadId,
    engine: parsed.engine,
    confidence: parsed.confidence,
    detectedTeam: parsed.detectedTeam,
    teamNumber: teamNumber ?? null,
    eventCode,
    eventName,
    matches: parsed.matches,
    teams: [...parsed.teamFrequency.entries()]
      .map(([team, count]) => ({ team, count }))
      .sort((a, b) => b.count - a.count || a.team - b.team),
    reconciliation,
    agreementCounts,
    warnings: parsed.warnings,
    persisted: uploadId !== null,
    rawTextPreview: parsed.rawText.slice(0, 2000),
  });
}
