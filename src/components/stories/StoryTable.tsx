import { LocaleLink } from '@/components/LocaleLink';
import { Flag } from '@/components/Flag';
import { Empty, cx } from '@/components/ui';
import { countryCode } from '@/lib/flags';
import type { Dict } from '@/lib/i18n';
import type { Story, StoryFormat, StoryRow } from '@/lib/stories';

/**
 * Таблица разбора.
 *
 * Одно устройство на все семь сюжетов: место, кто, и дальше столбцы, которые
 * сюжет сам о себе объявил. Поэтому новый сюжет не требует новой таблицы --
 * он объявляет свои столбцы, и этого довольно.
 *
 * Ведущий столбец -- тот, по которому сюжет отсортирован, -- набран ярче
 * остальных. Без этого в таблице из четырёх чисел не видно, какое из них
 * отвечает на заголовок.
 */

function format(value: number | string | null, kind: StoryFormat, locale: string): string {
  if (value === null || value === undefined) return '--';
  if (typeof value === 'string') return value;
  if (!Number.isFinite(value)) return '--';

  switch (kind) {
    case 'percent':
      return `${(value * 100).toFixed(0)}%`;
    case 'decimal':
      return value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    case 'integer':
      return Math.round(value).toLocaleString(locale);
    default:
      return value.toLocaleString(locale);
  }
}

/** Название строки: ссылка в профиль, когда строка о команде. */
function Subject({ row }: { row: StoryRow }) {
  const code = countryCode(row.country);

  const inside = (
    <span className="flex min-w-0 items-center gap-1.5">
      {code && <Flag code={code} title={row.country ?? ''} size="sm" />}
      <span className="min-w-0">
        <span className="block truncate text-[14px] font-semibold text-ink">
          {row.teamNumber !== null && <span className="nums mr-1.5 text-dim">{row.teamNumber}</span>}
          {row.title}
        </span>
        {row.subtitle && <span className="block truncate text-[12.5px] text-dim">{row.subtitle}</span>}
      </span>
    </span>
  );

  if (row.teamNumber === null) return inside;

  return (
    <LocaleLink href={`/teams/${row.teamNumber}`} className="block transition hover:text-crimson">
      {inside}
    </LocaleLink>
  );
}

/**
 * Число на полосе -- приём, снятый с таблиц FTSee.
 *
 * Столбец чисел отвечает на вопрос «сколько», но не на вопрос «насколько
 * больше соседа»: между 184 и 163 в таблице разницы не видно, пока их не
 * прочитаешь и не вычтешь. Полоса показывает эту разницу до чтения -- и
 * показывает заодно, что первые три строки оторвались от остальных, а дальше
 * идёт ровный хвост. Это и есть содержание разбора.
 *
 * Масштаб берётся по видимым строкам, а не от нуля: таблица показывает
 * верхушку, у которой значения близки, и полоса от нуля у всех пятнадцати
 * строк была бы почти полной.
 */
function Bar({ value, min, max }: { value: number; min: number; max: number }) {
  const span = max - min;
  // Пятнадцать процентов остаётся даже у последней строки: полоса нулевой
  // длины читается как «нет данных», а не как «меньше всех».
  const share = span > 0 ? 0.15 + 0.85 * ((value - min) / span) : 1;

  return (
    <span
      aria-hidden
      className="absolute inset-y-[3px] left-0 rounded-[3px] bg-crimson/25"
      style={{ width: `${Math.max(0, Math.min(100, share * 100))}%` }}
    />
  );
}

export function StoryTable({ story, t, locale }: { story: Story; t: Dict; locale: string }) {
  if (story.rows.length === 0) return <Empty>{t.stories.noData}</Empty>;

  const columns = t.stories.columns as Record<string, string | undefined>;

  /** Границы ведущего столбца -- на них и натягивается полоса. */
  const lead = story.columns.find((column) => column.lead);
  const figures = lead
    ? story.rows
        .map((row) => row.values[lead.key])
        .filter((value): value is number => typeof value === 'number' && Number.isFinite(value))
    : [];
  const min = figures.length > 0 ? Math.min(...figures) : 0;
  const max = figures.length > 0 ? Math.max(...figures) : 0;

  return (
    <div className="scroll-thin -mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
      <table className="w-full min-w-[32rem] border-collapse text-left">
        <thead>
          <tr className="border-b border-hairline">
            <th scope="col" className="label w-10 pb-2 pr-2 text-right">
              {t.stories.place}
            </th>
            <th scope="col" className="label pb-2 pr-3">
              {t.stories.subject}
            </th>
            {story.columns.map((column) => (
              <th
                key={column.key}
                scope="col"
                className={cx('label pb-2 pl-3 text-right', column.lead && 'text-crimson')}
              >
                {columns[column.label] ?? column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {story.rows.map((row) => (
            <tr key={`${row.place}:${row.title}`} className="border-b border-hairline/60 last:border-0">
              <td className="nums py-2 pr-2 text-right text-[13px] text-dim">{row.place}</td>
              <td className="min-w-0 max-w-[14rem] py-2 pr-3">
                <Subject row={row} />
              </td>
              {story.columns.map((column) => {
                const figure = row.values[column.key] ?? null;
                const onBar = column.lead && typeof figure === 'number' && Number.isFinite(figure);

                return (
                  <td
                    key={column.key}
                    className={cx(
                      'nums py-2 pl-3 text-right text-[14px] tabular-nums',
                      column.lead ? 'font-bold text-ink' : 'text-muted',
                    )}
                  >
                    {onBar ? (
                      /* Полоса лежит под числом, а не рядом: отдельный
                         столбец с полосами растянул бы таблицу вдвое, а на
                         телефоне она и так прокручивается вбок. */
                      <span className="relative inline-flex min-w-[4.5rem] items-center justify-end overflow-hidden rounded-[4px] bg-panel2 px-1.5 py-0.5">
                        <Bar value={figure as number} min={min} max={max} />
                        <span className="relative">{format(figure, column.format, locale)}</span>
                      </span>
                    ) : (
                      format(figure, column.format, locale)
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      {story.total !== null && story.total > story.rows.length && (
        <p className="mt-2 text-[12.5px] text-dim">
          {t.stories.rowsNote
            .replace('{shown}', String(story.rows.length))
            .replace('{total}', story.total.toLocaleString(locale))}
        </p>
      )}
    </div>
  );
}
