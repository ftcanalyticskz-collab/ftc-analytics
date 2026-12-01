/**
 * The site's name, as the banner of the landing page.
 *
 * It sits under the search rather than over it, because the search is what the
 * page is for -- but it is the name of the thing, so it is set large and widely
 * tracked rather than as a caption.
 *
 * Под именем -- лозунг, разнесённый на три слова с разделителями. Это не
 * описание сайта («данные о командах и турнирах») и не предложение его
 * прочитать: три слова, которые видно одним взглядом, а дальше идёт сама
 * сводка сезона.
 */
import { Mark } from '../shell/Mark';

export function HomeTitle({ tagline }: { tagline: string }) {
  /**
   * Лозунг разбирается на слова здесь, а не хранится массивом: в словаре он
   * остаётся обычной строкой, которую переводят целиком, а точки и пробелы
   * -- это уже оформление.
   */
  const words = tagline
    .split(/[.·•|]/)
    .map((word) => word.trim())
    .filter(Boolean);

  return (
    <div className="text-center sm:pt-1">
      <h1 className="flex items-center justify-center gap-2 text-[21px] font-extrabold uppercase leading-none tracking-[0.1em] text-ink sm:gap-4 sm:text-[46px] sm:tracking-[0.18em]">
        <span className="text-crimsonText">
          <Mark size={44} className="h-[34px] w-[34px] shrink-0 sm:h-[58px] sm:w-[58px]" />
        </span>
        <span>
          FTC <span className="text-crimsonText">Analytics</span>
        </span>
      </h1>

      {words.length > 1 ? (
        <p className="mt-2 flex flex-wrap items-center justify-center gap-x-2.5 gap-y-1 text-[11.5px] font-bold uppercase tracking-[0.3em] text-muted sm:mt-3.5 sm:gap-x-4 sm:text-[14px] sm:tracking-[0.42em]">
          {words.map((word, index) => (
            <span key={word} className="flex items-center gap-x-2.5 sm:gap-x-4">
              {/* Разделитель -- перед словом, а не после: так он никогда не
                  остаётся висеть в конце строки при переносе. */}
              {index > 0 && <span className="h-1 w-1 rounded-full bg-crimson" aria-hidden />}
              {word}
            </span>
          ))}
        </p>
      ) : (
        <p className="mt-1.5 text-[13px] text-muted sm:mt-2.5 sm:text-[15px]">{tagline}</p>
      )}
    </div>
  );
}
