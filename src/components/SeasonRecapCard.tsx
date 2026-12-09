'use client';

import { useEffect, useState, type ReactNode } from 'react';
import type { SeasonRecap } from '@/lib/seasonRecap';
import { countryCode } from '@/lib/flags';
import { seasonInfo } from '@/lib/seasons';
import { weekOf } from '@/lib/seasonWeeks';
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
  versus: string;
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
      // Ссылку на мгновение кладём в документ: по ссылке вне DOM часть
      // браузеров (Safari, старый Chromium) клик игнорирует, и кнопка
      // молча ничего не скачивает.
      link.rel = 'noopener';
      document.body.appendChild(link);
      link.click();
      link.remove();
      // Blob-URL отзываем не сразу: файл браузер забирает асинхронно, и
      // отзыв в тот же тик обрывал загрузку -- «нажал, а файла нет».
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
    <section className="relative shrink-0 overflow-hidden rounded-xl border border-hairline bg-void shadow-2xl">
      <Backdrop />

      <header className="relative flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-3">
        <span className="nums text-[15px] font-bold text-ink">
          {labels.title} {'·'} {season} {'·'} {teamNumber}
        </span>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={download}
            className="rounded-lg border border-crimson/50 bg-crimson/10 px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-crimsonText transition hover:bg-crimson/20"
          >
            {saving ? `${labels.download}...` : labels.download}
          </button>
          <button
            type="button"
            onClick={share}
            className="rounded-lg border border-hairline px-3 py-1.5 text-[13px] font-bold uppercase tracking-[0.1em] text-muted transition hover:border-crimson/50 hover:text-crimsonText"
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

      <div className="relative space-y-2.5 px-3 py-3.5 sm:px-4">
        {failed ? (
          <p className="py-8 text-center text-[13.5px] text-magma">{labels.failed}</p>
        ) : !recap ? (
          <p className="py-8 text-center text-[13.5px] text-dim">{labels.loading}</p>
        ) : !recap.competed ? (
          <p className="py-8 text-center text-[13.5px] text-dim">{labels.noSeason}</p>
        ) : (
          <>
            <Head recap={recap} season={season} labels={labels} locale={locale} />
            <RankGrid recap={recap} labels={labels} locale={locale} />
            <EventTiles recap={recap} labels={labels} />
            <PartnersBox recap={recap} season={season} labels={labels} />
            <TrendBox recap={recap} labels={labels} />
            {against && <CompareBox recap={recap} against={against} labels={labels} locale={locale} />}
            <p className="pt-1 text-center text-[13px] font-bold text-muted">
              ftcanalytics.kz
            </p>
          </>
        )}
      </div>
    </section>
  );
}

/**
 * Фон карточки -- те же соты и звёзды, что на фоне сайта.
 *
 * Карточку открывают, чтобы посмотреть и переслать, и плоская чёрная подложка
 * в ней читается как незагрузившийся блок. Рисунок лежит одним слоем под
 * содержимым: на вёрстку он не влияет и кликам не мешает.
 */
export function Backdrop() {
  const combs =
    'url("data:image/svg+xml;utf8,' +
    "<svg xmlns='http://www.w3.org/2000/svg' width='56' height='97'>" +
    "<g fill='none' stroke='rgba(255,77,77,0.07)' stroke-width='1.2'>" +
    "<path d='M28 0 L56 16 L56 48 L28 64 L0 48 L0 16 Z'/>" +
    "<path d='M0 48 L28 64 L28 96 L0 112 L-28 96 L-28 64 Z'/>" +
    "<path d='M56 48 L84 64 L84 96 L56 112 L28 96 L28 64 Z'/></g></svg>\")";

  return (
    <div
      aria-hidden
      className="pointer-events-none absolute inset-0"
      style={{
        backgroundImage: [
          'radial-gradient(900px 480px at 12% -8%, rgba(255,77,77,0.06), transparent 64%)',
          // Самые яркие звёзды -- чуть холоднее белого: настоящие звёзды
          // светят не чисто-белым, и лого команды -- белая искра, а не цветная.
          // Крупнее и с мягким ореолом вокруг -- на 1.7px точке цвет было не
          // разглядеть. Оттенок -- `--c-starlight`, а не `--c-alliance-blue`:
          // альянс красят матчем, искру -- декором.
          'radial-gradient(3.5px 3.5px at 30px 40px, rgb(var(--c-starlight) / 0.9) 0%, rgb(var(--c-starlight) / 0.25) 45%, transparent 70%)',
          'radial-gradient(1.2px 1.2px at 150px 95px, rgba(255,255,255,0.3), transparent 62%)',
          'radial-gradient(3px 3px at 85px 190px, rgb(var(--c-starlight) / 0.8) 0%, rgb(var(--c-starlight) / 0.2) 45%, transparent 70%)',
          'radial-gradient(1.1px 1.1px at 215px 230px, rgba(255,255,255,0.26), transparent 62%)',
          'radial-gradient(1.3px 1.3px at 55px 300px, rgba(255,255,255,0.32), transparent 62%)',
          combs,
        ].join(', '),
        backgroundSize: '100% 100%, 260px 360px, 260px 360px, 260px 360px, 260px 360px, 190px 340px, 46px 80px',
      }}
    />
  );
}

/** Карточка про сезон целиком, поэтому в шапке игра сезона, а не турнир. */
function Head({
  recap,
  season,
  labels,
  locale,
}: {
  recap: SeasonRecap;
  season: number;
  labels: RecapLabels;
  locale: string;
}) {
  const info = seasonInfo(season);
  const today = new Date().toLocaleDateString(locale, { year: 'numeric', month: '2-digit', day: '2-digit' });

  return (
    <div className="flex items-start gap-3">
      <TeamAvatar teamNumber={recap.teamNumber} season={season} size={64} />

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <span className="nums text-[30px] font-black leading-none text-crimsonText sm:text-[36px]">
            {recap.teamNumber}
          </span>
          {countryCode(recap.country) && <Flag code={countryCode(recap.country)!} title={recap.country ?? ''} />}
          {recap.state && <span className="text-[15px] font-extrabold text-ink">{recap.state}</span>}
        </div>
        <p className="truncate text-[20px] font-extrabold leading-tight text-ink sm:text-[24px]">
          {recap.name ?? ''}
        </p>
        <p className="text-[17px] font-bold uppercase leading-tight tracking-[0.02em] text-muted sm:text-[19px]">
          {labels.title}
        </p>
        <p className="nums mt-0.5 truncate text-[12.5px] font-semibold text-dim">
          {season} {'—'} {info.game} {'·'} {today}
        </p>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-1 sm:gap-1.5">
        <span className="whitespace-nowrap text-[11px] font-black leading-none text-ink sm:text-[15px]">
          FTC <span className="text-crimsonText">ANALYTICS</span>
        </span>
        <img src={info.logo} alt={info.game} width={78} height={57} className="h-auto w-[52px] sm:w-[78px]" />
      </div>
    </div>
  );
}

function sharePct(rank: number | null | undefined, total: number | null | undefined): string | null {
  if (!rank || !total) return null;
  return `${Math.round((rank / total) * 100)}%`;
}

/**
 * Сезон в трёх масштабах сразу: мир, страна, область.
 *
 * Ранг значит что-то только рядом с полем, в котором он взят: #185 из 4 007 в
 * мире и #2 из 7 по области -- это одна и та же команда в один и тот же день.
 * Поэтому рядом с каждым местом стоит и доля поля, которую команда обошла.
 */
function RankGrid({ recap, labels, locale }: { recap: SeasonRecap; labels: RecapLabels; locale: string }) {
  const scopes = recap.stats?.scopes;
  const stats = recap.stats;
  if (!scopes || !stats) return null;

  const region = recap.regionStanding;

  const columns = [
    {
      key: 'world',
      label: labels.world,
      total: scopes.world.total,
      standing: scopes.world,
      autoRank: null as number | null,
      teleopRank: null as number | null,
    },
    {
      key: 'country',
      label: countryCode(recap.country) ?? recap.country ?? labels.country,
      total: scopes.country?.total ?? null,
      standing: scopes.country,
      autoRank: null as number | null,
      teleopRank: null as number | null,
    },
    {
      key: 'region',
      label: recap.state ?? labels.region,
      total: region?.total ?? null,
      standing: null,
      /** The provider never publishes a region breakdown -- these three are
       *  computed the same way the overall region rank already is. */
      oprRank: region?.rank ?? null,
      autoRank: recap.regionAutoRank,
      teleopRank: recap.regionTeleopRank,
    },
  ].filter((column) => (column.key === 'region' ? Boolean(region?.rank) : Boolean(column.standing?.opr.rank)));

  // A season just started: no scope has ranked the team yet, and the matrix
  // below would collapse to one stretched full-width column with nothing to
  // its right -- the "broken table" look. Fall back to the same tile grid
  // the rest of the card already uses for its other stats.
  if (columns.length === 0) {
    return (
      <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
        <Tile label={`${recap.eventsPlayed} ${labels.events} · ${recap.record.wins}-${recap.record.losses}-${recap.record.ties}`}>
          <span className="nums text-[22px] font-black leading-none text-crimsonText">{fmt(scopes.world.opr.value, 1)}</span>
          <span className="ml-1.5 text-[12.5px] font-bold text-muted">{labels.opr}</span>
        </Tile>
        <Tile label={`${labels.auto} / ${labels.teleop}`}>
          <span className="nums text-[16px] font-bold text-ink">
            {fmt(scopes.world.auto.value, 1)} / {fmt(scopes.world.teleop.value, 1)}
          </span>
        </Tile>
        <Tile label={labels.bestMatch}>
          <span className="nums text-[18px] font-black text-crimsonText">{fmt(recap.bestMatch, 0)}</span>
        </Tile>
        <Tile label={`${labels.winRate} · ${labels.points}`}>
          <span className="nums text-[18px] font-black text-crimsonText">
            {recap.winRate != null ? pct(recap.winRate, 1) : labels.noData}
          </span>
          <span className="ml-1.5 nums text-[13px] font-bold text-muted">{fmt(recap.totalPoints, 0)} {labels.points}</span>
        </Tile>
      </div>
    );
  }

  const headRow = 'border-b border-hairline';
  const cell = 'nums flex flex-col items-center justify-center gap-0.5 px-1 py-2.5 text-center';
  const lead = 'flex flex-col justify-center gap-0.5 border-r border-hairline px-1.5 py-2.5 sm:px-3';

  return (
    <div className="overflow-hidden rounded-xl border border-hairline bg-panel/90">
      <div
        className="grid"
        style={{ gridTemplateColumns: `minmax(0, 1.2fr) repeat(${columns.length}, minmax(0, 1fr))` }}
      >
        <div className={cx(lead, headRow)}>
          <span className="nums text-[14px] font-extrabold text-ink sm:text-[15px]">
            {recap.eventsPlayed} {labels.events}
          </span>
          <span className="nums text-[13px] font-bold text-crimsonText">
            {recap.record.wins}-{recap.record.losses}-{recap.record.ties}
          </span>
        </div>
        {columns.map((column, index) => (
          <div
            key={column.key}
            className={cx(cell, headRow, index > 0 && 'border-l border-hairline')}
          >
            <span className="text-[12px] font-extrabold uppercase text-ink sm:text-[13.5px]">{column.label}</span>
            {column.total ? (
              <span className="nums text-[11.5px] font-bold text-dim">{column.total.toLocaleString(locale)}</span>
            ) : null}
          </div>
        ))}

        <Row
          lead={
            <>
              <span className="nums text-[26px] font-black leading-none text-crimsonText sm:text-[34px]">
                {fmt(scopes.world.opr.value, 1)}
              </span>
              <span className="text-[12.5px] font-bold text-muted">{labels.opr}</span>
            </>
          }
          cells={columns.map((column) => {
            const rank = column.key === 'region' ? column.oprRank ?? null : column.standing?.opr.rank ?? null;
            const slice = sharePct(rank, column.total);

            return rank ? (
              <>
                <span className="text-[17px] font-extrabold text-ink sm:text-[22px]">#{rank}</span>
                {slice && <span className="text-[11.5px] font-bold text-scarlet">{slice}</span>}
              </>
            ) : (
              <span className="text-[12.5px] font-bold text-dim">{labels.noData}</span>
            );
          })}
        />

        <Row
          lead={
            <span className="nums text-[12.5px] font-extrabold leading-snug text-ink sm:text-[14px]">
              {fmt(scopes.world.auto.value, 1)}
              <i className="mx-1 text-[12px] font-bold not-italic text-muted">{labels.auto}</i>
              {' / '}
              {fmt(scopes.world.teleop.value, 1)}
              <i className="ml-1 text-[12px] font-bold not-italic text-muted">{labels.teleop}</i>
            </span>
          }
          cells={columns.map((column) => {
            const auto = column.key === 'region' ? column.autoRank : (column.standing?.auto.rank ?? null);
            const teleop = column.key === 'region' ? column.teleopRank : (column.standing?.teleop.rank ?? null);

            return auto || teleop ? (
              <span className="whitespace-nowrap text-[12.5px] font-bold text-ink sm:text-[16px]">
                {auto ? `#${auto}` : '—'}
                {' / '}
                {teleop ? `#${teleop}` : '—'}
              </span>
            ) : (
              <span className="text-[12.5px] font-bold text-dim">{'—'}</span>
            );
          })}
        />

        {/* Лучший матч и итог сезона идут полосой во всю ширину: рангов для
            них провайдер не публикует, и три клетки «нет данных» подряд
            выглядели как сломанная таблица, а не как честный пропуск. */}
        <div className="col-span-full flex flex-wrap items-center gap-x-2 gap-y-1.5 border-b border-hairline px-2 py-2.5 sm:px-3">
          <span className="nums text-[20px] font-black leading-none text-crimsonText">{fmt(recap.bestMatch, 0)}</span>
          <span className="text-[12.5px] font-bold text-muted">{labels.bestMatch}</span>
          {/* Who it was with and against -- a score alone invites "against
              what?", and a bare team number says less than its avatar does. */}
          {recap.bestMatchDetail && (
            <span className="flex flex-wrap items-center gap-1.5">
              {recap.bestMatchDetail.partners.length > 0 && (
                <TeamStrip teams={recap.bestMatchDetail.partners} season={recap.season} />
              )}
              {recap.bestMatchDetail.opponents.length > 0 && (
                <>
                  <span className="text-[11px] font-black uppercase tracking-[0.08em] text-dim">{labels.versus}</span>
                  <TeamStrip teams={recap.bestMatchDetail.opponents} season={recap.season} />
                </>
              )}
              {recap.bestMatchDetail.eventName && (
                <span className="nums truncate text-[12.5px] font-semibold text-dim">
                  {'· '}
                  {recap.bestMatchDetail.eventName}
                </span>
              )}
            </span>
          )}
        </div>

        <div className="col-span-full flex flex-wrap items-baseline gap-x-5 gap-y-1 px-2 py-2.5 sm:px-3">
          <span className="nums text-[20px] font-black leading-none text-crimsonText">
            {recap.winRate != null ? pct(recap.winRate, 1) : labels.noData}
          </span>
          <span className="text-[12.5px] font-bold text-muted">{labels.winRate}</span>
          <span className="nums text-[20px] font-black leading-none text-crimsonText">{fmt(recap.totalPoints, 0)}</span>
          <span className="text-[12.5px] font-bold text-muted">{labels.points}</span>
        </div>
      </div>
    </div>
  );
}

/** Одна строка матрицы: подпись слева, по одной клетке на масштаб. */
function Row({ lead, cells, last }: { lead: ReactNode; cells: ReactNode[]; last?: boolean }) {
  const line = last ? '' : 'border-b border-hairline';

  return (
    <>
      <div className={cx('flex flex-col justify-center gap-0.5 border-r border-hairline px-1.5 py-2.5 sm:px-3', line)}>
        {lead}
      </div>
      {cells.map((content, index) => (
        <div
          key={index}
          className={cx(
            'nums flex flex-col items-center justify-center gap-0.5 px-0.5 py-2.5 text-center sm:px-1',
            line,
            index > 0 && 'border-l border-hairline',
          )}
        >
          {content}
        </div>
      ))}
    </>
  );
}

/** Турнир, на котором команда показала свой лучший OPR, и её лучшее место за сезон. */
function EventTiles({ recap, labels }: { recap: SeasonRecap; labels: RecapLabels }) {
  const best = [...recap.events].sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))[0] ?? null;
  if (!recap.bestEvent && !best) return null;

  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
      <Tile label={labels.highestOprEvent}>
        {recap.bestEvent ? (
          <>
            <span className="nums text-[17px] font-black leading-none text-crimsonText sm:text-[20px]">
              {fmt(recap.bestEvent.opr, 1)}
            </span>
            <span className="block truncate text-[12.5px] font-bold text-ink sm:text-[14px]">
              {recap.bestEvent.name ?? recap.bestEvent.code}
            </span>
            <span className="nums block truncate text-[11px] font-semibold text-dim sm:text-[12.5px]">
              {recap.bestEvent.date ?? ''} {'·'} {recap.bestEvent.code}
              {(() => {
                const week = weekOf(recap.season, recap.bestEvent!.date);
                return week !== null ? ` · W${week}` : '';
              })()}
            </span>
          </>
        ) : (
          <span className="text-[13px] text-dim">{labels.noData}</span>
        )}
      </Tile>

      <Tile label={labels.bestEvent}>
        {best ? (
          <>
            <span className="nums text-[17px] font-black leading-none text-crimsonText sm:text-[20px]">
              {best.rank ? `#${best.rank}` : labels.noData}
            </span>
            <span className="block truncate text-[12.5px] font-bold text-ink sm:text-[14px]">{best.name ?? best.code}</span>
            <span className="mt-0.5 flex items-center justify-between gap-1.5">
              <span className="nums truncate text-[11px] font-semibold text-dim sm:text-[12.5px]">
                {best.wins}-{best.losses}-{best.ties}
                {(() => {
                  const week = weekOf(recap.season, best.date);
                  return week !== null ? ` · W${week}` : '';
                })()}
              </span>
              {best.awards.length > 0 && (
                <span className="flex shrink-0 gap-1">
                  {best.awards.map((badge) => (
                    <AwardRibbon key={badge} badge={badge} />
                  ))}
                </span>
              )}
            </span>
          </>
        ) : (
          <span className="text-[13px] text-dim">{labels.noData}</span>
        )}
      </Tile>
    </div>
  );
}

function Tile({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-xl border border-hairline bg-panel/90 px-2 py-2 sm:px-3 sm:py-2.5">
      <span className="block text-[10px] font-extrabold uppercase tracking-[0.06em] text-muted sm:text-[11.5px]">{label}</span>
      <div className="mt-1 min-w-0">{children}</div>
    </div>
  );
}

/** A small row of avatar + number, for the teams on one side of a match. */
function TeamStrip({ teams, season }: { teams: { teamNumber: number }[]; season: number }) {
  return (
    <span className="flex items-center gap-1">
      {teams.map((team) => (
        <span key={team.teamNumber} className="flex items-center gap-1">
          <TeamAvatar teamNumber={team.teamNumber} season={season} size={20} />
          <span className="nums text-[12.5px] font-bold text-ink">{team.teamNumber}</span>
        </span>
      ))}
    </span>
  );
}

/** Напарники -- та часть сезона, которой нет ни в одном рейтинге. */
function PartnersBox({ recap, season, labels }: { recap: SeasonRecap; season: number; labels: RecapLabels }) {
  if (!recap.bestPartner && !recap.mostPlayedWith) return null;

  return (
    <div className="grid grid-cols-2 gap-2 sm:gap-2.5">
      <Tile label={labels.bestPartner}>
        <PartnerRow partner={recap.bestPartner} season={season} labels={labels} />
      </Tile>
      <Tile label={labels.mostPlayed}>
        <PartnerRow partner={recap.mostPlayedWith} season={season} labels={labels} />
      </Tile>
    </div>
  );
}

function PartnerRow({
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
    <div className="flex items-center gap-1.5 sm:gap-2.5">
      <TeamAvatar teamNumber={partner.teamNumber} season={season} size={24} />
      <span className="min-w-0 flex-1">
        <span className="nums block text-[14px] font-extrabold text-ink sm:text-[16px]">{partner.teamNumber}</span>
        <span className="block truncate text-[11px] text-muted sm:text-[12.5px]">{partner.name ?? ''}</span>
      </span>
      <span className="nums shrink-0 text-right text-[10.5px] font-bold text-muted sm:text-[12.5px]">
        {partner.matches} {labels.matches}
        <br />
        {labels.avgScore} {fmt(partner.averageScore, 0)}
      </span>
    </div>
  );
}

/** OPR по турнирам: пустую часть дорожки не рисуем -- она читается как часть столбика. */
function TrendBox({ recap, labels }: { recap: SeasonRecap; labels: RecapLabels }) {
  if (recap.progression.length === 0) return null;

  const peak = Math.max(...recap.progression.map((point) => point.opr ?? 0), 1);

  return (
    <div className="rounded-xl border border-hairline bg-panel/90 px-3 py-3 sm:px-4">
      <span className="block text-[11.5px] font-extrabold uppercase tracking-[0.06em] text-muted">
        {labels.progression}
      </span>

      <div className="mt-2.5 flex items-end gap-3 sm:gap-4">
        {recap.progression.map((point) => {
          const best = (point.opr ?? 0) === peak;

          return (
            <div key={point.eventCode} className="flex min-w-0 flex-1 flex-col items-center">
              <span className={cx('nums text-[16px] font-black', best ? 'text-blush' : 'text-ink')}>
                {fmt(point.opr, 1)}
              </span>
              {/* Столбик рекорда светлее остальных -- так "лучший турнир" виден
                  с одного взгляда, не читая чисел. Бейджи наград лежат прямо
                  на столбике: это те же данные, что в блоке «Awards» выше, но
                  здесь они отвечают на вопрос "что команда взяла именно тут",
                  глядя на график. Форма ленточки -- как на реальных наградных
                  лентах FIRST, а не просто пилюля. */}
              <div className="mt-1.5 flex h-[96px] w-full flex-col-reverse items-center border-b border-hairline sm:h-[124px]">
                <div
                  className={cx(
                    'relative flex w-full flex-col items-center gap-1 rounded-t-lg pt-1.5 transition-all duration-700',
                    best ? 'bg-blush shadow-[0_0_20px_rgba(204,204,204,0.25)]' : 'bg-muted/70',
                  )}
                  style={{ height: `${Math.max(((point.opr ?? 0) / peak) * 100, 14).toFixed(1)}%` }}
                >
                  {point.awards.map((badge) => (
                    <AwardRibbon key={badge} badge={badge} />
                  ))}
                </div>
              </div>
              <span className="nums mt-1.5 w-full truncate text-center text-[11.5px] font-semibold text-dim">
                {point.date ?? ''}
              </span>
              <span className="nums w-full truncate text-center text-[12.5px] font-extrabold text-muted">
                {point.eventCode}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Бейдж награды в форме наградной ленты (вымпел с заострённым низом), а не пилюли.
 * Цвет кодирует тип: альянсные награды (WIN/FIN) -- синий, Inspire -- золотой/оранжевый,
 * остальные -- приглушённый серый. Цвета захардкожены как у остального recap-набора. */
function AwardRibbon({ badge }: { badge: string }) {
  const isAlliance = badge === 'WIN' || badge === 'FIN';
  const isInspire = badge.startsWith('INSP');
  const color = isAlliance ? '#3b82f6' : isInspire ? '#e0b84a' : '#6b6b6b';

  return (
    <span
      className="inline-flex items-center justify-center px-1.5 pb-[3px] pt-[2px] text-[8px] font-extrabold uppercase leading-none tracking-[0.03em] text-void"
      style={{ backgroundColor: color, clipPath: 'polygon(0 0, 100% 0, 100% 100%, 50% 82%, 0 100%)' }}
    >
      {badge}
    </span>
  );
}

/** Выбранный для сравнения сезон живёт отдельным блоком: всё выше -- про один сезон. */
function CompareBox({
  recap,
  against,
  labels,
  locale,
}: {
  recap: SeasonRecap;
  against: SeasonRecap;
  labels: RecapLabels;
  locale: string;
}) {
  return (
    <div className="rounded-xl border border-hairline bg-panel/90 px-3 py-3 sm:px-4">
      <span className="nums block text-[11.5px] font-extrabold uppercase tracking-[0.06em] text-muted">
        {recap.season} {'·'} {against.season}
      </span>
      <table className="mt-1.5 w-full text-left text-[13.5px]">
        <thead className="text-dim">
          <tr>
            <th className="w-full py-1 pr-2 font-semibold" />
            <th className="px-2 py-1 text-right font-semibold text-crimsonText">{recap.season}</th>
            <th className="px-2 py-1 text-right font-semibold">{against.season}</th>
          </tr>
        </thead>
        <tbody className="nums divide-y divide-hairline">
          <Versus label={labels.opr} now={fmt(recap.stats?.opr ?? null, 1)} then={fmt(against.stats?.opr ?? null, 1)} />
          <Versus
            label={labels.world}
            now={rankText(recap.stats?.worldRank, recap.stats?.worldTotal, locale, labels.noData)}
            then={rankText(against.stats?.worldRank, against.stats?.worldTotal, locale, labels.noData)}
          />
          <Versus
            label={labels.winRate}
            now={recap.winRate != null ? pct(recap.winRate, 0) : labels.noData}
            then={against.winRate != null ? pct(against.winRate, 0) : labels.noData}
          />
          <Versus
            label={labels.record}
            now={recap.stats ? `${recap.stats.wins}-${recap.stats.losses}-${recap.stats.ties}` : labels.noData}
            then={against.stats ? `${against.stats.wins}-${against.stats.losses}-${against.stats.ties}` : labels.noData}
          />
          <Versus
            label={labels.events}
            now={String(recap.eventsPlayed)}
            then={String(against.eventsPlayed)}
          />
          <Versus
            label={labels.awards}
            now={String(recap.stats?.awards.length ?? 0)}
            then={String(against.stats?.awards.length ?? 0)}
          />
          <Versus label={labels.points} now={fmt(recap.totalPoints, 0)} then={fmt(against.totalPoints, 0)} />
        </tbody>
      </table>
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
