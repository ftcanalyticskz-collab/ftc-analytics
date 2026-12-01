import type { AllianceInsight, Confidence, MatchForecast, PredictionFactor } from '@/lib/prediction';
import { cx, fmt, pct } from './ui';

/**
 * The wording this panel needs, as plain strings.
 *
 * The panel is rendered both on the server and inside the score dialog, which
 * is a client component -- taking the strings rather than the whole dictionary
 * keeps the dialog's payload to what it actually shows.
 */
export interface ForecastLabels {
  title: string;
  expected: string;
  /** Подпись строки с шансом на победу. */
  winChance: string;
  confidence: string;
  high: string;
  medium: string;
  low: string;
  spread: string;
  /** Carries a {count} placeholder. */
  spreadNote: string;
  method: string;
  methodCalibration: string;
  spreadUnmeasured: string;
  why: string;
  factor: string;
  edge: string;
  even: string;
  estimate: string;
  factors: Record<string, string>;
  projected: string;
  penalties: string;
  penaltyNote: string;
  insights: string;
  /** Each carries placeholders; see the dictionary. */
  overlap: string;
  complement: string;
  carry: string;
}

/**
 * A match forecast, with the reasoning next to it.
 *
 * A percentage on its own is a claim nobody can check, so nothing here is shown
 * without what produced it: the expected scores, the measured error of that
 * estimate at this event, and the factor-by-factor comparison the two alliances
 * actually differ on. The label says plainly that this is an estimate.
 */
export function ForecastPanel({
  forecast,
  redLabel,
  blueLabel,
  labels,
  compact,
}: {
  forecast: MatchForecast;
  redLabel: string;
  blueLabel: string;
  labels: ForecastLabels;
  /** Drops the factor table, for a list of many matches. */
  compact?: boolean;
}) {
  const redAhead = forecast.redWin >= 0.5;

  return (
    <section className="rounded-lg border border-hairline bg-panel2/40 p-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="label">{labels.title}</span>
        <ConfidenceTag value={forecast.confidence} labels={labels} />
      </div>

      {/* The two expected scores, and the odds that follow from them. */}
      <div className="mt-2 grid grid-cols-2 gap-2">
        <Side
          label={redLabel}
          alliance="red"
          expected={forecast.expectedRed}
          chance={forecast.redWin}
          ahead={redAhead}
          labels={labels}
        />
        <Side
          label={blueLabel}
          alliance="blue"
          expected={forecast.expectedBlue}
          chance={forecast.blueWin}
          ahead={!redAhead}
          labels={labels}
        />
      </div>

      <div className="mt-2 flex h-2 overflow-hidden rounded bg-panel2">
        <span className="bg-allianceRed/70" style={{ width: `${(forecast.redWin * 100).toFixed(1)}%` }} />
        <span className="bg-allianceBlue/70" style={{ width: `${(forecast.blueWin * 100).toFixed(1)}%` }} />
      </div>

      {/* What the odds rest on: this model's own error, measured here. */}
      <p className="nums mt-2 text-[13px] leading-relaxed text-dim">
        {labels.spread} ±{fmt(forecast.spread, 0)} —{' '}
        {forecast.measured
          ? labels.spreadNote.replace('{count}', String(forecast.sample))
          : labels.spreadUnmeasured}
      </p>

      {/* Как из этих двух чисел получается процент.
          Процент без объяснения -- это просто цифра, которой предлагают
          верить. Здесь написано, откуда он взялся, теми же числами, что
          стоят выше, и сказано, насколько он сбывался на деле. */}
      <p className="mt-1 text-[13px] leading-relaxed text-dim">
        {labels.method
          .replace('{margin}', Math.abs(Math.round(forecast.margin)).toString())
          .replace('{spread}', Math.round(forecast.spread).toString())}{' '}
        <span className="text-faint">{labels.methodCalibration}</span>
      </p>

      {/* Where those points are expected to come from. */}
      {!compact && (
        <div className="mt-2 border-t border-hairline pt-2">
          <span className="label">{labels.projected}</span>
          <table className="mt-1 w-full text-left text-[13px]">
            <tbody className="nums divide-y divide-hairline">
              <Split
                label={labels.factors.auto}
                red={forecast.projected.red.auto}
                blue={forecast.projected.blue.auto}
              />
              <Split
                label={labels.factors.teleop}
                red={forecast.projected.red.teleop}
                blue={forecast.projected.blue.teleop}
              />
              <Split
                label={labels.factors.endgame}
                red={forecast.projected.red.endgame}
                blue={forecast.projected.blue.endgame}
              />
              <Split
                label={labels.penalties}
                red={forecast.projected.red.penalty}
                blue={forecast.projected.blue.penalty}
                tone="scarlet"
              />
            </tbody>
          </table>
          {forecast.projected.red.penalty !== null && (
            <p className="mt-1 text-[12.5px] text-dim">{labels.penaltyNote}.</p>
          )}
        </div>
      )}

      {!compact && forecast.insights.length > 0 && (
        <div className="mt-2 border-t border-hairline pt-2">
          <span className="label">{labels.insights}</span>
          <ul className="mt-1 space-y-0.5">
            {forecast.insights.map((insight, index) => (
              <li
                key={`${insight.alliance}-${insight.kind}-${index}`}
                className={cx(
                  'text-[13px] leading-relaxed',
                  insight.alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue',
                )}
              >
                {insightText(insight, labels)}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!compact && (
        <div className="scroll-thin mt-2 overflow-auto border-t border-hairline pt-2">
          <span className="label">{labels.why}</span>
          <table className="mt-1 w-full text-left text-[13px]">
            <thead className="text-dim">
              <tr>
                <th className="py-1 pr-2 font-semibold">{labels.factor}</th>
                <th className="px-2 py-1 text-right font-semibold text-allianceRed">{redLabel}</th>
                <th className="px-2 py-1 text-right font-semibold text-allianceBlue">{blueLabel}</th>
                <th className="px-2 py-1 text-right font-semibold">{labels.edge}</th>
              </tr>
            </thead>
            <tbody className="nums divide-y divide-hairline">
              {forecast.factors.map((factor) => (
                <Row key={factor.key} factor={factor} labels={labels} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-2 text-[12.5px] leading-relaxed text-dim">{labels.estimate}.</p>
    </section>
  );
}

function Side({
  label,
  alliance,
  expected,
  chance,
  ahead,
  labels,
}: {
  label: string;
  alliance: 'red' | 'blue';
  expected: number;
  chance: number;
  ahead: boolean;
  labels: ForecastLabels;
}) {
  return (
    <div
      className={cx(
        'rounded-lg border p-2',
        alliance === 'red'
          ? ahead
            ? 'border-allianceRed/70 bg-allianceRed/15'
            : 'border-hairline bg-panel2/40'
          : ahead
            ? 'border-allianceBlue/70 bg-allianceBlue/15'
            : 'border-hairline bg-panel2/40',
      )}
    >
      <span className={cx('label', alliance === 'red' ? 'text-allianceRed' : 'text-allianceBlue')}>{label}</span>
      <div className="nums mt-0.5 flex items-baseline gap-2">
        <span className="text-xl font-bold text-ink">{pct(chance, 0)}</span>
        <span className="text-[13px] text-muted">
          {labels.expected} {fmt(expected, 0)}
        </span>
      </div>
    </div>
  );
}

function Row({ factor, labels }: { factor: PredictionFactor; labels: ForecastLabels }) {
  return (
    <tr>
      <td className="py-1 pr-2 text-muted">{labels.factors[factor.key] ?? factor.key}</td>
      <td className={cx('px-2 py-1 text-right', factor.edge === 'red' ? 'font-bold text-allianceRed' : 'text-ink')}>
        {fmt(factor.red, 1)}
      </td>
      <td className={cx('px-2 py-1 text-right', factor.edge === 'blue' ? 'font-bold text-allianceBlue' : 'text-ink')}>
        {fmt(factor.blue, 1)}
      </td>
      <td
        className={cx(
          'px-2 py-1 text-right text-[12.5px] font-bold uppercase tracking-[0.1em]',
          factor.edge === 'red' ? 'text-allianceRed' : factor.edge === 'blue' ? 'text-allianceBlue' : 'text-dim',
        )}
      >
        {factor.edge === 'even' ? labels.even : factor.edge === 'red' ? '◀' : '▶'}
      </td>
    </tr>
  );
}

function ConfidenceTag({ value, labels }: { value: Confidence; labels: ForecastLabels }) {
  const label = value === 'high' ? labels.high : value === 'medium' ? labels.medium : labels.low;

  return (
    <span
      className={cx(
        'rounded-md border px-1.5 py-0.5 text-[12.5px] font-bold uppercase tracking-[0.1em]',
        value === 'high'
          ? 'border-emerald/50 bg-emerald/10 text-emerald'
          : value === 'medium'
            ? 'border-flare/50 bg-flare/10 text-flare'
            : 'border-hairline bg-panel2 text-dim',
      )}
    >
      {labels.confidence}: {label}
    </span>
  );
}

function Split({
  label,
  red,
  blue,
  tone,
}: {
  label: string;
  red: number | null;
  blue: number | null;
  tone?: 'scarlet';
}) {
  const ahead = red !== null && blue !== null && red !== blue;

  return (
    <tr>
      <td className="py-1 pr-2 text-muted">{label}</td>
      <td
        className={cx(
          'px-2 py-1 text-right',
          tone === 'scarlet' ? 'text-scarlet' : ahead && (red ?? 0) > (blue ?? 0) ? 'font-bold text-allianceRed' : 'text-ink',
        )}
      >
        {fmt(red, 0)}
      </td>
      <td
        className={cx(
          'px-2 py-1 text-right',
          tone === 'scarlet' ? 'text-scarlet' : ahead && (blue ?? 0) > (red ?? 0) ? 'font-bold text-allianceBlue' : 'text-ink',
        )}
      >
        {fmt(blue, 0)}
      </td>
    </tr>
  );
}

/** One measured finding about an alliance, put into words. */
function insightText(insight: AllianceInsight, labels: ForecastLabels): string {
  const phase = (key?: string) => (key ? labels.factors[key] ?? key : '');

  if (insight.kind === 'overlap') {
    return labels.overlap
      .replace('{teams}', insight.teams.join(' & '))
      .replace('{phase}', phase(insight.phase));
  }

  if (insight.kind === 'complement') {
    return labels.complement
      .replace('{first}', String(insight.teams[0] ?? ''))
      .replace('{firstPhase}', phase(insight.phases?.[0]))
      .replace('{second}', String(insight.teams[1] ?? ''))
      .replace('{secondPhase}', phase(insight.phases?.[1]));
  }

  return labels.carry
    .replace('{team}', String(insight.teams[0] ?? ''))
    .replace('{share}', pct(insight.share ?? 0, 0));
}
