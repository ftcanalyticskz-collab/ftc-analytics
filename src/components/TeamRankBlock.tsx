import type { RegionStanding } from '@/lib/regionRank';
import type { Dict } from '@/lib/i18n';
import { fmt, topShare } from './ui';

/**
 * The headline standing: one OPR figure and where it places the team.
 *
 * World, country and region read as one block because they answer the same
 * question at three scales, and a rank without its denominator ("#9") says
 * much less than "#9 of 43".
 *
 * It is filled rather than tinted. This is the one number a profile is opened
 * for, and a faint wash behind it made it look like a note about the page
 * instead of the headline of it. The fill uses the deep red, not the accent:
 * white on the accent red is about 2.9:1, which no amount of boldness fixes.
 */
export function TeamRankBlock({
  opr,
  world,
  country,
  region,
  countryName,
  regionName,
  locale,
  t,
}: {
  opr: number | null;
  world: RegionStanding;
  country: RegionStanding;
  region: RegionStanding;
  countryName: string | null;
  regionName: string | null;
  locale: string;
  t: Dict;
}) {
  /**
   * Строка без места не показывается вовсе.
   *
   * «USA --» и «TX --» стояли у любой команды, чей регион ещё не посчитан, и
   * читались как «мест нет», хотя значат «пока не знаем». Мировое место
   * остаётся всегда: по нему блок и открывают.
   */
  const rows = [
    { label: t.header.worldRank, standing: world },
    { label: countryName ?? t.events.country, standing: country },
    { label: regionName ?? t.events.stateRegion, standing: region },
  ].filter(
    (row, index): row is { label: string; standing: RegionStanding } =>
      index === 0 || row.standing.rank !== null,
  );

  return (
    <div className="flex items-stretch overflow-hidden rounded-xl bg-crimsonDeep text-white shadow-sm shadow-crimsonDeep/40">
      <div className="flex min-w-[3.9rem] flex-col items-center justify-center px-2 py-2 sm:min-w-[5.5rem] sm:px-4 sm:py-3">
        <span className="nums text-2xl font-extrabold leading-none text-white sm:text-3xl">{fmt(opr, 0)}</span>
        <span className="mt-0.5 text-[11px] font-bold uppercase tracking-[0.1em] text-white/90 sm:mt-1 sm:text-[12.5px]">npOPR</span>
      </div>

      {/* Строки на flex, а не таблицей.
          Таблица не сжимается ниже своей минимальной ширины, и у команды с
          местом «#133 / 3,273» числа уезжали под край красного блока: он
          обрезает всё, что в него не влезло. Здесь подпись укорачивается, а
          число остаётся целым -- оно и есть содержание строки. */}
      <div className="flex min-w-0 flex-1 flex-col justify-center gap-0.5 border-l border-white/25 px-2 py-1.5 text-[11.5px] sm:px-3 sm:py-2 sm:text-[13px]">
        {rows.map((row) => (
          <div key={row.label} className="flex items-baseline justify-between gap-1.5">
            <span className="min-w-0 truncate font-semibold text-white/90">{row.label}</span>
            <span className="nums shrink-0 whitespace-nowrap font-bold text-white">
              {row.standing.rank ? `#${row.standing.rank}` : '--'}
              {row.standing.total ? (
                <span className="font-semibold text-white/90"> / {row.standing.total.toLocaleString(locale)}</span>
              ) : null}
              {/* Доля в скобках -- только на широком экране: на телефоне
                  строка из места, размера поля и процента не помещается, а
                  процент из первых двух и считается. */}
              {row.standing.rank && row.standing.total ? (
                <span className="ml-1 hidden font-semibold text-white/90 sm:inline">
                  {/**
                   * «Верхние X%», как и везде на сайте.
                   *
                   * Здесь стояла обратная доля -- та, кого команда опережает,
                   * -- и первая в мире читалась как «100%», тогда как в
                   * таблице рейтинга та же команда в той же строке читалась
                   * как «0.0%», а на странице стран порог зовётся «Top 1%».
                   * Одно число, три прочтения; осталось одно, и со словом,
                   * чтобы скобка не требовала догадки.
                   */}
                  (top {topShare(row.standing.rank, row.standing.total)})
                </span>
              ) : null}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
