/**
 * Schedule upload pipeline:
 *
 *   upload -> text extraction -> match parser -> team detection ->
 *   schedule reconstruction -> database matching -> match intelligence
 *
 * Text extraction prefers a PDF's own text layer (exact, instant) and falls
 * back to OCR for images and scanned PDFs. The parser is deliberately tolerant:
 * printed FTC schedules come in several layouts, OCR mangles digits, and a
 * drive team photographing a sheet in a gym will not produce clean input. Every
 * parsed row carries its own confidence so the UI can show what to re-check.
 */

export interface ParsedScheduleMatch {
  matchNumber: number;
  field: string | null;
  timeLabel: string | null;
  redTeams: number[];
  blueTeams: number[];
  confidence: number;
  rawLine: string;
}

export interface ParsedSchedule {
  engine: 'pdf-text' | 'ocr' | 'plain-text';
  rawText: string;
  matches: ParsedScheduleMatch[];
  /** Every team number seen, by how often it appeared. */
  teamFrequency: Map<number, number>;
  /** The team the sheet most likely belongs to, if one stands out. */
  detectedTeam: number | null;
  confidence: number;
  warnings: string[];
}

/** FTC team numbers are 1-6 digits; anything longer is a time or a score. */
const TEAM_PATTERN = /\b(\d{1,6})\b/g;

/** Plausible range for a current team number. */
const MIN_TEAM = 1;
const MAX_TEAM = 99999;

const TIME_PATTERN = /\b(\d{1,2}:\d{2}(?:\s*[AaPp][Mm])?)\b/;
const FIELD_PATTERN = /\b(?:field|fld)\s*[:#]?\s*(\d+|[A-Z])\b/i;
const MATCH_PATTERN = /\b(?:match|m|q|qual(?:ification)?)\s*[:#]?\s*(\d{1,3})\b/i;

// ---------------------------------------------------------------------------
// Text extraction
// ---------------------------------------------------------------------------

export async function extractText(
  buffer: Buffer,
  mimeType: string,
): Promise<{ text: string; engine: ParsedSchedule['engine']; warnings: string[] }> {
  const warnings: string[] = [];

  if (mimeType === 'application/pdf') {
    try {
      const { default: pdfParse } = (await import('pdf-parse')) as unknown as {
        default: (data: Buffer) => Promise<{ text: string }>;
      };
      const result = await pdfParse(buffer);
      const text = result.text?.trim() ?? '';
      if (text.length > 40) return { text, engine: 'pdf-text', warnings };
      warnings.push('The PDF has no usable text layer; falling back to OCR.');
    } catch (error) {
      warnings.push(`PDF text extraction failed (${error instanceof Error ? error.message : 'unknown'}); falling back to OCR.`);
    }
  }

  if (mimeType === 'text/plain' || mimeType === 'text/csv') {
    return { text: buffer.toString('utf8'), engine: 'plain-text', warnings };
  }

  const { text, warnings: ocrWarnings } = await runOcr(buffer);
  return { text, engine: 'ocr', warnings: [...warnings, ...ocrWarnings] };
}

async function runOcr(buffer: Buffer): Promise<{ text: string; warnings: string[] }> {
  const warnings: string[] = [];
  try {
    const { createWorker } = await import('tesseract.js');
    const worker = await createWorker('eng');
    try {
      // A schedule is digits, colons and a handful of words -- restricting the
      // character set cuts the usual OCR confusions (O/0, l/1) considerably.
      await worker.setParameters({
        tessedit_char_whitelist: '0123456789:-#./ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz ',
      });
      const { data } = await worker.recognize(buffer);
      return { text: data.text ?? '', warnings };
    } finally {
      await worker.terminate();
    }
  } catch (error) {
    warnings.push(
      `OCR is unavailable (${error instanceof Error ? error.message : 'unknown'}). tesseract.js downloads its language model on first use, which needs network access.`,
    );
    return { text: '', warnings };
  }
}

// ---------------------------------------------------------------------------
// Match parser + team detection
// ---------------------------------------------------------------------------

function candidateTeams(line: string, exclude: Set<number>): { value: number; index: number }[] {
  const found: { value: number; index: number }[] = [];
  TEAM_PATTERN.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = TEAM_PATTERN.exec(line)) !== null) {
    const value = Number.parseInt(match[1], 10);
    if (value < MIN_TEAM || value > MAX_TEAM) continue;
    if (exclude.has(match.index)) continue;
    found.push({ value, index: match.index });
  }
  return found;
}

/**
 * Parse one schedule row. FTC qualification rows are "match, [time], [field],
 * red1, red2, blue1, blue2" in some order; we anchor on the match number, strip
 * the time and field tokens so their digits are not read as teams, and take the
 * remaining numbers in reading order as red then blue.
 */
export function parseScheduleLine(line: string): ParsedScheduleMatch | null {
  const original = line;
  let working = line.replace(/\s+/g, ' ').trim();
  if (working.length < 6) return null;

  let confidence = 0.5;

  const timeMatch = TIME_PATTERN.exec(working);
  const timeLabel = timeMatch?.[1] ?? null;
  if (timeLabel) {
    working = working.replace(timeMatch![0], ' ');
    confidence += 0.1;
  }

  const fieldMatch = FIELD_PATTERN.exec(working);
  const field = fieldMatch ? `Field ${fieldMatch[1]}` : null;
  if (fieldMatch) {
    working = working.replace(fieldMatch[0], ' ');
    confidence += 0.1;
  }

  let matchNumber: number | null = null;
  const labelled = MATCH_PATTERN.exec(working);
  if (labelled) {
    matchNumber = Number.parseInt(labelled[1], 10);
    working = working.replace(labelled[0], ' ');
    confidence += 0.2;
  }

  const numbers = candidateTeams(working, new Set());

  // Unlabelled layouts put a small leading number in the match column.
  if (matchNumber === null && numbers.length >= 5 && numbers[0].value <= 150) {
    matchNumber = numbers.shift()!.value;
  }

  if (matchNumber === null || matchNumber < 1 || matchNumber > 300) return null;

  const teams = numbers.filter((entry) => entry.value >= 100).map((entry) => entry.value);
  if (teams.length < 2) return null;

  // Two robots per alliance is the current format; a four-number row splits in
  // the middle, and an odd row is reported at reduced confidence.
  if (teams.length === 4) confidence += 0.2;
  else confidence -= 0.15;

  const half = Math.ceil(teams.length / 2);
  const redTeams = teams.slice(0, half);
  const blueTeams = teams.slice(half);

  if (blueTeams.length === 0) return null;

  // Duplicated numbers inside one row almost always mean a misread digit.
  const unique = new Set(teams);
  if (unique.size !== teams.length) confidence -= 0.2;

  return {
    matchNumber,
    field,
    timeLabel,
    redTeams,
    blueTeams,
    confidence: Math.max(0.05, Math.min(1, confidence)),
    rawLine: original.trim(),
  };
}

export function parseSchedule(text: string, engine: ParsedSchedule['engine'], warnings: string[] = []): ParsedSchedule {
  const lines = text.split(/\r?\n/);
  const parsed: ParsedScheduleMatch[] = [];
  const localWarnings = [...warnings];

  for (const line of lines) {
    const match = parseScheduleLine(line);
    if (match) parsed.push(match);
  }

  // --- Schedule reconstruction ---------------------------------------------
  // Keep the highest-confidence row per match number and order the sheet.
  const byNumber = new Map<number, ParsedScheduleMatch>();
  for (const match of parsed) {
    const existing = byNumber.get(match.matchNumber);
    if (!existing || match.confidence > existing.confidence) byNumber.set(match.matchNumber, match);
  }
  const matches = [...byNumber.values()].sort((a, b) => a.matchNumber - b.matchNumber);

  if (parsed.length > matches.length) {
    localWarnings.push(`${parsed.length - matches.length} duplicate row(s) collapsed by match number.`);
  }

  // Gaps in the match numbering mean rows were missed by the extractor.
  if (matches.length >= 2) {
    const expected = matches[matches.length - 1].matchNumber - matches[0].matchNumber + 1;
    if (expected > matches.length) {
      localWarnings.push(
        `Match numbers run ${matches[0].matchNumber}-${matches[matches.length - 1].matchNumber} but only ${matches.length} rows parsed -- ${expected - matches.length} row(s) were missed.`,
      );
    }
  }

  // --- Team detection ------------------------------------------------------
  const teamFrequency = new Map<number, number>();
  for (const match of matches) {
    for (const team of [...match.redTeams, ...match.blueTeams]) {
      teamFrequency.set(team, (teamFrequency.get(team) ?? 0) + 1);
    }
  }

  /**
   * At an FTC event every team plays the same number of qualification matches,
   * so frequency alone does not identify the sheet's owner. A single-team sheet
   * (the "my matches" print-out) does stand out: its owner appears in every
   * row. We only claim a detection when that is clearly true.
   */
  let detectedTeam: number | null = null;
  if (matches.length >= 2) {
    const [top] = [...teamFrequency.entries()].sort((a, b) => b[1] - a[1]);
    if (top && top[1] === matches.length && teamFrequency.size > 2) detectedTeam = top[0];
  }

  const confidence = matches.length
    ? matches.reduce((sum, match) => sum + match.confidence, 0) / matches.length
    : 0;

  if (matches.length === 0) {
    localWarnings.push('No schedule rows recognised. A sharper, straight-on photo of the printed schedule usually fixes this.');
  }

  return {
    engine,
    rawText: text,
    matches,
    teamFrequency,
    detectedTeam,
    confidence,
    warnings: localWarnings,
  };
}

// ---------------------------------------------------------------------------
// Database matching
// ---------------------------------------------------------------------------

export interface ScheduleReconciliation {
  matchNumber: number;
  /** The key of the official match this row was matched to. */
  matchedKey: string | null;
  agreement: 'exact' | 'partial' | 'conflict' | 'unmatched';
  detail: string;
}

/**
 * Reconcile a parsed sheet against the official schedule already synced for an
 * event. This is what makes the upload useful rather than decorative: a row
 * that agrees with the official schedule confirms the OCR read, and one that
 * disagrees tells the team the sheet is stale or the read is wrong.
 */
export function reconcile(
  parsed: ParsedSchedule,
  official: { matchNumber: number; key: string; red: number[]; blue: number[] }[],
): ScheduleReconciliation[] {
  const byNumber = new Map(official.map((entry) => [entry.matchNumber, entry]));

  return parsed.matches.map((row) => {
    const target = byNumber.get(row.matchNumber);
    if (!target) {
      return {
        matchNumber: row.matchNumber,
        matchedKey: null,
        agreement: 'unmatched' as const,
        detail: 'No official match with this number at the event.',
      };
    }

    const sameSet = (a: number[], b: number[]) => a.length === b.length && a.every((value) => b.includes(value));
    const parsedTeams = [...row.redTeams, ...row.blueTeams];
    const officialTeams = [...target.red, ...target.blue];

    if (sameSet(row.redTeams, target.red) && sameSet(row.blueTeams, target.blue)) {
      return { matchNumber: row.matchNumber, matchedKey: target.key, agreement: 'exact' as const, detail: 'Matches the official schedule.' };
    }

    if (sameSet(parsedTeams, officialTeams)) {
      return {
        matchNumber: row.matchNumber,
        matchedKey: target.key,
        agreement: 'partial' as const,
        detail: 'Same four teams, alliances swapped -- the sheet column order was read backwards.',
      };
    }

    const overlap = parsedTeams.filter((team) => officialTeams.includes(team)).length;
    return {
      matchNumber: row.matchNumber,
      matchedKey: target.key,
      agreement: 'conflict' as const,
      detail: `${overlap} of ${officialTeams.length} teams agree with the official schedule (official: ${target.red.join('/')} vs ${target.blue.join('/')}).`,
    };
  });
}
