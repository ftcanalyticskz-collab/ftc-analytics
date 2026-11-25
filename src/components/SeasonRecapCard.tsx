'use client';

import { useEffect, useState } from 'react';
import type { SeasonRecap } from '@/lib/seasonRecap';
import type { ScopeStanding } from '@/lib/evolution';
import { countryCode } from '@/lib/flags';
import { Flag } from './Flag';
import { TeamAvatar } from './TeamAvatar';
import { cx, fmt, pct } from './ui';

/**
 * One season, as a card worth sending to someone.
 *
 * Loaded only when it is opened -- a profile that fetched this on every view
 * would pay for a report almost nobody asked for. Two seasons can be put side
 * by side, which is the question this card raises the moment it is read: was
 * that better or worse than last year?
 */

export interface RecapLabels {
  title: string;
  download: string;
  share: string;
  compare: string;
  close: string;
  bestEvent: string;
  highestOprEvent: string;
  bestPartner: string;
  mostPlayed: string;
  progression: string;
  points: string;
  bestMatch: string;
  noSeason: string;
  copied: string;
  matches: string;
  avgScore: string;
  compareWith: string;
  auto: string;
  teleop: string;
  endgame: string;
  loading: string;
  failed: string;
  noData: string;
  opr: string;
  world: string;
  country: string;
  region: string;
  winRate: string;
  record: string;
  awards: string;
  events: string;
  season: string;
}

export function SeasonRecapCard({
  teamNumber,
  season,
  seasons,
  labels,
  locale,
  onClose,
}: {
  teamNumber: number;
  season: number;
  /** Every season the team competed in, for the comparison picker. */
  seasons: number[];
  labels: RecapLabels;
  locale: string;
  onClose: () => void;
}) {
  const [recap, setRecap] = useState<SeasonRecap | null>(null);
  const [against, setAgainst] = useState<SeasonRecap | null>(null);
  const [compareSeason, setCompareSeason] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/v1/teams/${teamNumber}/season-recap/${season}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then((data: SeasonRecap) => {
        if (!cancelled) setRecap(data);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    return () => {
      cancelled = true;
    };
  }, [teamNumber, season]);

  useEffect(() => {
    if (compareSeason === null) {
      setAgainst(null);
      return;
    }

    let cancelled = false;
    fetch(`/api/v1/teams/${teamNumber}/season-recap/${compareSeason}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error('failed'))))
      .then((data: SeasonRecap) => {
        if (!cancelled) setAgainst(data);
      })
      .catch(() => {
        if (!cancelled) setAgainst(null);
      });

    return () => {
      cancelled = true;
    };
  }, [teamNumber, compareSeason]);

  /**
   * The recap as an image, drawn rather than screenshotted.
   *
   * Rasterising the card itself would need a DOM-to-canvas library and would
   * still trip over the avatar's cross-origin request and the web font. Drawing
   * the figures straight onto a canvas keeps it exact, instant and dependency
   * free -- and what people share is the numbers, not the chrome around them.
   */
  const [saving, setSaving] = useState(false);

  async function download() {
    if (!recap || saving) return;
    setSaving(true);

    try {
      /**
       * Картинку рисует сервер -- тот же маршрут, что и обложку сайта. Это
       * одна разметка на все карточки вместо рисования на canvas в браузере,
       * и шрифты в ней те же, что на сайте.
       */
      const response = await fetch(`/api/recap/${recap.season}/${recap.teamNumber}`);
      if (!response.ok) return;

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `ftc-${recap.teamNumber}-${recap.season}.png`;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      // Сеть отказала -- кнопка просто ничего не сделает, это не ошибка,
      // о которой стоит кричать поверх карточки.
    } finally {
      setSaving(false);
    }
  }

  async function share() {
    const url = `${window.location.origin}/${season}/teams/${teamNumber}`;
    try {
      if (navigator.share) {
        await navigator.share({ title: `${teamNumber} — ${season}`, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // A refused share or a blocked clipboard is not an error worth shouting.
    }
  }

  const others = seasons.filter((entry) => entry !== season);

  return (
    <section className="rounded-xl border border-hairline bg-panel shadow-2xl">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3">
        <span className="nums text-[15px] font-bold text-ink">
          {labels.title} · {season} · {teamNumber}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={download}
            className="rounded-lg border border-crimson/50 bg-crimson/10 px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-crimson transition hover:bg-crimson/20"
          >
            {saving ? `${labels.download}...` : labels.download}
          </button>
          <button
            type="button"
            onClick={share}
            className="rounded-lg border border-hairline px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimson"
          >
            {copied ? labels.copied : labels.share}
          </button>

          {others.length > 0 && (
            <select
              value={compareSeason ?? ''}
              onChange={(event) => setCompareSeason(event.target.value ? Number(event.target.value) : null)}
              className="h-8 rounded-lg border border-hairline bg-panel2 px-2 text-[13px] text-ink outline-none transition focus:border-crimson/50"
            >
              <option value="">{labels.compare}</option>
              {others.map((entry) => (
                <option key={entry} value={entry}>
                  {labels.compareWith} {entry}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            className="rounded-md border border-hairline px-2 py-0.5 text-[14px] text-dim transition hover:border-magma/40 hover:text-magma"
          >
            {'✕'}
          </button>
        </div>
      </header>

      <div className="space-y-4 px-4 py-4">
        {failed ? (
          <p className="py-8 text-center text-[13.5px] text-magma">{labels.failed}</p>
        ) : !recap ? (
          <p className="py-8 text-center text-[13.5px] text-dim">{labels.loading}</p>
        ) : !recap.competed ? (
          <p className="py-8 text-center text-[13.5px] text-dim">{labels.noSeason}</p>
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-3 border-b border-hairline pb-3">
              <TeamAvatar teamNumber={recap.teamNumber} season={season} size={40} />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="nums text-lg font-bold text-crimson">{recap.teamNumber}</span>
                  {countryCode(recap.country) && (
                    <Flag code={countryCode(recap.country)!} title={recap.country ?? ''} />
                  )}
                  <span className="truncate text-[15px] font-semibold text-ink">{recap.name ?? ''}</span>
                </div>
                <p className="truncate text-[13px] text-dim">
                  {[recap.state, recap.country].filter(Boolean).join(', ')}
                </p>
              </div>
            </div>

            <Stats recap={recap} against={against} labels={labels} locale={locale} />

            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <Tile title={labels.highestOprEvent}>
                {recap.bestEvent ? (
                  <>
                    <span className="block truncate text-[13.5px] font-semibold text-ink">
                      {recap.bestEvent.name ?? recap.bestEvent.code}
                    </span>
                    <span className="nums text-[13px] text-muted">
                      {labels.opr} {fmt(recap.bestEvent.opr, 1)} · {labels.record} {recap.bestEvent.wins}-
                      {recap.bestEvent.losses}-{recap.bestEvent.ties}
                    </span>
                  </>
                ) : (
                  <span className="text-[13px] text-dim">{labels.noData}</span>
                )}
              </Tile>

              <Tile title={labels.bestEvent}>
                {recap.events.length > 0 ? (
                  (() => {
                    const best = [...recap.events].sort(
                      (a, b) => (a.rank ?? 9999) - (b.rank ?? 9999),
                    )[0];
                    return (
                      <>
                        <span className="block truncate text-[13.5px] font-semibold text-ink">
                          {best.name ?? best.code}
                        </span>
                        <span className="nums text-[13px] text-muted">
                          {best.rank ? `#${best.rank}` : labels.noData} · {best.wins}-{best.losses}-{best.ties}
                        </span>
                      </>
                    );
                  })()
                ) : (
                  <span className="text-[13px] text-dim">{labels.noData}</span>
                )}
              </Tile>

              <Tile title={labels.bestPartner}>
                <Partner partner={recap.bestPartner} season={season} labels={labels} />
              </Tile>

              <Tile title={labels.mostPlayed}>
                <Partner partner={recap.mostPlayedWith} season={season} labels={labels} />
              </Tile>
            </div>

            {recap.progression.length > 0 && (
              <div className="rounded-lg border border-hairline bg-panel2/40 p-3">
                <span className="label">{labels.progression}</span>
                <div className="mt-2 flex items-end gap-3">
                  {recap.progression.map((point) => {
                    const peak = Math.max(...recap.progression.map((entry) => entry.opr ?? 0), 1);
                    return (
                      <div key={point.eventCode} className="flex w-16 shrink-0 flex-col items-center gap-1">
                        <span className="nums text-[13px] font-bold text-ink">{fmt(point.opr, 0)}</span>
                        <div className="flex h-20 w-full items-end rounded bg-panel2">
                          <div
                            className="w-full rounded bg-crimson/80 transition-all duration-700"
                            style={{ height: `${(((point.opr ?? 0) / peak) * 100).toFixed(1)}%` }}
                          />
                        </div>
                        <span className="nums truncate text-[12.5px] text-dim">{point.eventCode}</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  );
}

function Tile({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-hairline bg-panel2/40 p-2.5">
      <span className="label">{title}</span>
      <div className="mt-1">{children}</div>
    </div>
  );
}

function Partner({
  partner,
  season,
  labels,
}: {
  partner: SeasonRecap['bestPartner'];
  season: number;
  labels: RecapLabels;
}) {
  if (!partner) return <span className="text-[13px] text-dim">{labels.noData}</span>;

  return (
    <div className="flex items-center gap-2">
      <TeamAvatar teamNumber={partner.teamNumber} season={season} size={24} />
      <span className="min-w-0">
        <span className="nums block text-[13.5px] font-bold text-ink">{partner.teamNumber}</span>
        <span className="block truncate text-[13px] text-dim">{partner.name ?? ''}</span>
      </span>
      <span className="nums ml-auto shrink-0 text-right text-[12.5px] text-muted">
        {partner.matches} {labels.matches}
        <br />
        {labels.avgScore} {fmt(partner.averageScore, 0)}
      </span>
    </div>
  );
}

/**
 * The season at three scales at once.
 *
 * A rank only means something beside the field it was earned in: #28 of 1,310
 * worldwide and #3 of 44 at home are the same team on the same day. The matrix
 * puts each measurement in a row and each field in a column, so one glance
 * answers "how good is that" in all three -- which a vertical list never did.
 */
function Stats({
  recap,
  against,
  labels,
  locale,
}: {
  recap: SeasonRecap;
  against: SeasonRecap | null;
  labels: RecapLabels;
  locale: string;
}) {
  const scopes = recap.stats?.scopes;

  // Only the fields this team was actually ranked in get a column.
  const columns = [
    { key: 'world', label: labels.world, standing: scopes?.world ?? null },
    { key: 'country', label: recap.country ?? labels.country, standing: scopes?.country ?? null },
    { key: 'region', label: recap.state ?? labels.region, standing: scopes?.region ?? null },
  ].filter((column) => column.standing && column.standing.opr.rank !== null);

  const rows: { key: string; label: string; pick: (standing: ScopeStanding) => ScopeStanding['opr'] }[] = [
    { key: 'opr', label: labels.opr, pick: (standing) => standing.opr },
    { key: 'auto', label: labels.auto, pick: (standing) => standing.auto },
    { key: 'teleop', label: labels.teleop, pick: (standing) => standing.teleop },
    { key: 'endgame', label: labels.endgame, pick: (standing) => standing.endgame },
  ];

  return (
    <div className="space-y-3">
      {columns.length > 0 && (
        <div className="scroll-thin overflow-auto rounded-lg border border-hairline">
          <table className="w-full text-left text-[13.5px]">
            <thead className="bg-panel2 text-dim">
              <tr>
                <th className="w-full px-3 py-2 font-semibold" />
                {columns.map((column) => (
                  <th key={column.key} className="whitespace-nowrap px-3 py-2 text-right font-semibold">
                    <span className="block text-ink">{column.label}</span>
                    {column.standing?.total ? (
                      <span className="nums block text-[12.5px] font-normal text-dim">
                        {column.standing.total.toLocaleString(locale)}
                      </span>
                    ) : null}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="nums divide-y divide-hairline">
              {rows.map((row) => {
                const value = scopes ? row.pick(scopes.world).value : null;
                if (value === null) return null;

                return (
                  <tr key={row.key}>
                    <td className="px-3 py-2">
                      <span className="text-muted">{row.label}</span>
                      <span className="ml-2 font-bold text-crimson">{fmt(value, 1)}</span>
                    </td>

                    {columns.map((column) => {
                      const stat = column.standing ? row.pick(column.standing) : null;
                      const total = column.standing?.total ?? null;

                      return (
                        <td key={column.key} className="whitespace-nowrap px-3 py-2 text-right">
                          {stat?.rank ? (
                            <>
                              <span className="font-bold text-ink">#{stat.rank}</span>
                              {total ? (
                                <span className="ml-1 text-[13px] text-scarlet">
                                  {Math.round((stat.rank / total) * 100)}%
                                </span>
                              ) : null}
                            </>
                          ) : (
                            <span className="text-dim">{labels.noData}</span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* What the season produced, which no field ranks. */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
        <Figure
          label={labels.winRate}
          value={recap.stats?.winRate != null ? pct(recap.stats.winRate, 0) : labels.noData}
        />
        <Figure
          label={labels.record}
          value={recap.stats ? `${recap.stats.wins}-${recap.stats.losses}-${recap.stats.ties}` : labels.noData}
        />
        <Figure label={labels.events} value={String(recap.stats?.events ?? 0)} />
        <Figure label={labels.awards} value={String(recap.stats?.awards.length ?? 0)} />
        <Figure label={labels.bestMatch} value={fmt(recap.bestMatch, 0) ?? labels.noData} />
      </div>

      {/* A chosen comparison season keeps its own block, so the matrix above
          stays about one season. */}
      {against && (
        <div className="rounded-lg border border-hairline bg-panel2/40 p-3">
          <span className="label">
            {recap.season} {'\u00b7'} {against.season}
          </span>
          <table className="mt-1.5 w-full text-left text-[13.5px]">
            <thead className="text-dim">
              <tr>
                <th className="w-full py-1 pr-2 font-semibold" />
                <th className="px-2 py-1 text-right font-semibold text-crimson">{recap.season}</th>
                <th className="px-2 py-1 text-right font-semibold">{against.season}</th>
              </tr>
            </thead>
            <tbody className="nums divide-y divide-hairline">
              <Versus
                label={labels.opr}
                now={fmt(recap.stats?.opr ?? null, 1) ?? labels.noData}
                then={fmt(against.stats?.opr ?? null, 1) ?? labels.noData}
              />
              <Versus
                label={labels.world}
                now={rankText(recap.stats?.worldRank, recap.stats?.worldTotal, locale, labels.noData)}
                then={rankText(against.stats?.worldRank, against.stats?.worldTotal, locale, labels.noData)}
              />
              <Versus
                label={labels.winRate}
                now={recap.stats?.winRate != null ? pct(recap.stats.winRate, 0) : labels.noData}
                then={against.stats?.winRate != null ? pct(against.stats.winRate, 0) : labels.noData}
              />
              <Versus
                label={labels.record}
                now={recap.stats ? `${recap.stats.wins}-${recap.stats.losses}-${recap.stats.ties}` : labels.noData}
                then={
                  against.stats ? `${against.stats.wins}-${against.stats.losses}-${against.stats.ties}` : labels.noData
                }
              />
              <Versus
                label={labels.events}
                now={String(recap.stats?.events ?? 0)}
                then={String(against.stats?.events ?? 0)}
              />
              <Versus
                label={labels.awards}
                now={String(recap.stats?.awards.length ?? 0)}
                then={String(against.stats?.awards.length ?? 0)}
              />
              <Versus
                label={labels.points}
                now={fmt(recap.totalPoints, 0) ?? labels.noData}
                then={fmt(against.totalPoints, 0) ?? labels.noData}
              />
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Figure({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-hairline bg-panel2/40 p-2">
      <span className="label">{label}</span>
      <span className="nums mt-0.5 block text-[15px] font-bold text-ink">{value}</span>
    </div>
  );
}

function Versus({ label, now, then }: { label: string; now: string; then: string }) {
  return (
    <tr>
      <td className="py-1.5 pr-2 text-muted">{label}</td>
      <td className="px-2 py-1.5 text-right font-bold text-ink">{now}</td>
      <td className="px-2 py-1.5 text-right text-muted">{then}</td>
    </tr>
  );
}

function rankText(
  rank: number | null | undefined,
  total: number | null | undefined,
  locale: string,
  empty: string,
): string {
  if (!rank) return empty;
  return total ? `#${rank} / ${total.toLocaleString(locale)}` : `#${rank}`;
}

export { cx };
