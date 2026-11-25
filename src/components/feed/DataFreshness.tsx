import { fill, type Dict } from '@/lib/i18n';

/**
 * Когда данные в последний раз проверяли.
 *
 * Время показано в UTC и абсолютным, а не в виде «пять минут назад». Причин
 * две. Страница кэшируется, и «пять минут назад», посчитанное при сборке,
 * через час скажет неправду, не изменившись; а турниры FTC идут в сорока
 * часовых поясах, и UTC -- единственное время, которое читается одинаково из
 * любого из них.
 *
 * Отдельная строка, а не мелкий текст в подвале: «актуальность данных» -- это
 * то, за чем на такую страницу приходят, и она обязана быть видна рядом с
 * самими данными.
 */
export function DataFreshness({
  checkedAt,
  t,
  locale,
}: {
  /** Время последней проверки, ISO. Null -- проверки ещё не было. */
  checkedAt: string | null;
  t: Dict;
  locale: string;
}) {
  const label = checkedAt
    ? fill(t.today.updated, {
        time: new Date(checkedAt).toLocaleString(locale, {
          day: 'numeric',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          timeZone: 'UTC',
        }) + ' UTC',
      })
    : t.today.updatedNever;

  return (
    <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[12.5px] text-dim">
      <span className="inline-flex items-center gap-1.5">
        <span
          aria-hidden
          className={checkedAt ? 'h-1.5 w-1.5 rounded-full bg-live' : 'h-1.5 w-1.5 rounded-full bg-hairline'}
        />
        {checkedAt ? <time dateTime={checkedAt}>{label}</time> : label}
      </span>
      <span className="hidden sm:inline">{'·'}</span>
      <span className="max-w-prose">{t.today.autoNote}</span>
    </p>
  );
}
