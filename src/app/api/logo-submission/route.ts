import { NextResponse } from 'next/server';
import { persist, hasPersistence } from '@/lib/db';

export const dynamic = 'force-dynamic';

const ACCEPTED = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml', 'image/gif']);
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * The actual "upload, send it to us" behind the logo button on a team's
 * profile. Stored in Postgres, not on disk: a serverless function's own
 * filesystem does not survive past the request, so a file saved there would
 * be gone before anyone could review it.
 */
export async function POST(request: Request): Promise<NextResponse> {
  if (!hasPersistence()) {
    return NextResponse.json({ error: 'notConfigured' }, { status: 503 });
  }

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json({ error: 'badRequest' }, { status: 400 });
  }

  const teamNumber = Number.parseInt(String(form.get('team') ?? ''), 10);
  if (!Number.isInteger(teamNumber) || teamNumber < 1 || teamNumber > 99999) {
    return NextResponse.json({ error: 'badTeam' }, { status: 400 });
  }

  const file = form.get('file');
  if (!(file instanceof File)) {
    return NextResponse.json({ error: 'noFile' }, { status: 400 });
  }

  const mimeType = file.type || 'application/octet-stream';
  if (!ACCEPTED.has(mimeType)) {
    return NextResponse.json({ error: 'badType' }, { status: 415 });
  }

  if (file.size === 0 || file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'badSize' }, { status: 413 });
  }

  const imageData = Buffer.from(await file.arrayBuffer());

  const id = await persist('logoSubmission.save', (db) =>
    db.logoSubmission.create({
      data: { teamNumber, fileName: file.name, mimeType, byteSize: file.size, imageData },
      select: { id: true },
    }),
  );

  return id
    ? NextResponse.json({ ok: true })
    : NextResponse.json({ error: 'saveFailed' }, { status: 500 });
}
