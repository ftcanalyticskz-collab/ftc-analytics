'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Badge, Empty, Panel, cx, pct } from './ui';

/** Input method 3: upload a printed or photographed schedule. */

interface ParsedRow {
  matchNumber: number;
  field: string | null;
  timeLabel: string | null;
  redTeams: number[];
  blueTeams: number[];
  confidence: number;
  rawLine: string;
}

interface Reconciliation {
  matchNumber: number;
  matchedKey: string | null;
  agreement: 'exact' | 'partial' | 'conflict' | 'unmatched';
  detail: string;
}

interface UploadResult {
  engine: string;
  confidence: number;
  detectedTeam: number | null;
  teamNumber: number | null;
  eventName: string | null;
  matches: ParsedRow[];
  teams: { team: number; count: number }[];
  reconciliation: Reconciliation[];
  warnings: string[];
  persisted: boolean;
  nextMatch: {
    label: string;
    ourAlliance: 'red' | 'blue';
    winChance: number;
    headline: string;
    partners: number[];
    opponents: number[];
  } | null;
  rawTextPreview: string;
}

const AGREEMENT_TONE: Record<Reconciliation['agreement'], 'flare' | 'scarlet' | 'magma' | 'neutral'> = {
  exact: 'flare',
  partial: 'scarlet',
  conflict: 'magma',
  unmatched: 'neutral',
};

export function UploadPanel({ teamNumber }: { teamNumber?: number }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);

  async function upload(file: File) {
    setBusy(true);
    setError(null);
    setResult(null);
    setFileName(file.name);

    try {
      const body = new FormData();
      body.append('file', file);
      if (teamNumber) body.append('team', String(teamNumber));

      const response = await fetch('/api/upload-schedule', { method: 'POST', body });
      const json = await response.json();

      if (!response.ok) {
        setError(json.error ?? `Upload failed (${response.status}).`);
        return;
      }
      setResult(json as UploadResult);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Upload failed.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Panel
      title="Schedule upload (OCR)"
      action={<Badge tone="plasma">PNG / JPG / WEBP / PDF</Badge>}
      bodyClassName="space-y-4"
    >
      <div
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          const file = event.dataTransfer.files?.[0];
          if (file) void upload(file);
        }}
        className={cx(
          'rounded-xl border border-dashed p-6 text-center transition',
          dragging ? 'border-cyan bg-cyan/5' : 'border-hairline bg-panel2/40',
        )}
      >
        <p className="text-sm text-ink">Drop a schedule here, or</p>
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          disabled={busy}
          className="mt-3 rounded-lg border border-cyan/40 bg-cyan/10 px-4 py-2 text-xs font-semibold uppercase tracking-[0.14em] text-cyan transition hover:bg-cyan/20 disabled:opacity-50"
        >
          {busy ? 'Reading...' : 'Choose a file'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.csv,image/png,image/jpeg,image/webp,application/pdf"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void upload(file);
          }}
        />
        <p className="mt-3 text-[13px] text-muted">
          A PDF with a text layer is read exactly; photos and scans go through OCR, which downloads its language model on
          first use.
        </p>
        {fileName && <p className="mt-2 text-[13px] text-dim">{fileName}</p>}
      </div>

      {busy && (
        <div className="relative h-1 overflow-hidden rounded-full bg-hairline">
          <div className="absolute inset-y-0 w-1/3 animate-sweep rounded-full bg-cyan" />
        </div>
      )}

      {error && <p className="rounded-lg border border-magma/40 bg-magma/10 p-3 text-sm text-magma">{error}</p>}

      <AnimatePresence>
        {result && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-4"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="cyan">{result.engine}</Badge>
              <Badge tone={result.confidence > 0.7 ? 'flare' : result.confidence > 0.45 ? 'scarlet' : 'magma'}>
                {pct(result.confidence)} confidence
              </Badge>
              <Badge tone="neutral">{result.matches.length} rows</Badge>
              {result.detectedTeam && <Badge tone="plasma">Detected team {result.detectedTeam}</Badge>}
              {result.eventName && <Badge tone="cyan">{result.eventName}</Badge>}
              {!result.persisted && <Badge tone="neutral">not persisted (no database)</Badge>}
            </div>

            {result.warnings.length > 0 && (
              <ul className="space-y-1 rounded-lg border border-scarlet/30 bg-scarlet/5 p-3 text-[13.5px] text-scarlet">
                {result.warnings.map((warning) => (
                  <li key={warning}>{warning}</li>
                ))}
              </ul>
            )}

            {result.nextMatch && (
              <div className="rounded-lg border border-cyan/30 bg-cyan/5 p-3">
                <div className="label">Match intelligence from this upload</div>
                <p className="mt-1 text-sm text-ink">
                  {result.nextMatch.label} -- {result.nextMatch.ourAlliance} alliance with{' '}
                  {result.nextMatch.partners.join(', ') || 'no partner listed'} against{' '}
                  {result.nextMatch.opponents.join(', ') || 'unknown'}, win chance{' '}
                  <span className="nums font-semibold text-cyan">{pct(result.nextMatch.winChance)}</span>.
                </p>
                <p className="mt-1 text-[13.5px] text-muted">{result.nextMatch.headline}</p>
              </div>
            )}

            {result.matches.length === 0 ? (
              <Empty>No schedule rows were recognised in this file.</Empty>
            ) : (
              <div className="scroll-thin max-h-80 overflow-auto rounded-lg border border-hairline">
                <table className="w-full text-left text-[13.5px]">
                  <thead className="sticky top-0 bg-panel2 text-dim">
                    <tr>
                      <th className="px-3 py-2 font-semibold">Match</th>
                      <th className="px-3 py-2 font-semibold">Red</th>
                      <th className="px-3 py-2 font-semibold">Blue</th>
                      <th className="px-3 py-2 font-semibold">Conf.</th>
                      <th className="px-3 py-2 font-semibold">Official schedule</th>
                    </tr>
                  </thead>
                  <tbody className="nums divide-y divide-hairline">
                    {result.matches.map((row) => {
                      const check = result.reconciliation.find((entry) => entry.matchNumber === row.matchNumber);
                      return (
                        <tr key={row.matchNumber} className="hover:bg-panel2/60">
                          <td className="px-3 py-2 font-semibold text-ink">
                            {row.matchNumber}
                            {row.timeLabel && <span className="ml-1 text-dim">{row.timeLabel}</span>}
                            {row.field && <span className="ml-1 text-dim">{row.field}</span>}
                          </td>
                          <td className="px-3 py-2 text-allianceRed">{row.redTeams.join(' / ')}</td>
                          <td className="px-3 py-2 text-allianceBlue">{row.blueTeams.join(' / ')}</td>
                          <td className="px-3 py-2 text-muted">{pct(row.confidence)}</td>
                          <td className="px-3 py-2">
                            {check ? (
                              <span className="flex flex-col gap-1">
                                <Badge tone={AGREEMENT_TONE[check.agreement]}>{check.agreement}</Badge>
                                <span className="text-[13px] text-muted">{check.detail}</span>
                              </span>
                            ) : (
                              <span className="text-dim">not checked</span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}

            {result.rawTextPreview && (
              <details className="rounded-lg border border-hairline bg-panel2/40 p-3">
                <summary className="cursor-pointer text-[13px] font-semibold uppercase tracking-[0.14em] text-muted">
                  Extracted text
                </summary>
                <pre className="scroll-thin mt-2 max-h-56 overflow-auto whitespace-pre-wrap text-[13px] leading-relaxed text-dim">
                  {result.rawTextPreview}
                </pre>
              </details>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </Panel>
  );
}
