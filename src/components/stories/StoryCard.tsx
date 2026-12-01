import { LocaleLink } from '@/components/LocaleLink';
import { Flag } from '@/components/Flag';
import { cx } from '@/components/ui';
import { countryCode } from '@/lib/flags';
import type { Dict } from '@/lib/i18n';
import { STORY_KEY, type Story } from '@/lib/stories';

/**
 * Карточка разбора на обзорной странице.
 *
 * Карточка несёт вопрос, ответ и три верхние строки -- и это весь смысл такого
 * устройства: обзорная страница должна отвечать на свои семь вопросов сама, а
 * не быть списком ссылок с названиями. За подробностями и способом подсчёта
 * идут внутрь, но тому, кто просто хочет знать, у какой страны сильнейшие
 * команды, открывать ничего не нужно.
 */
export function StoryCard({ story, t, locale }: { story: Story; t: Dict; locale: string }) {
  const key = STORY_KEY[story.slug];
  const lead = story.columns.find((column) => column.lead) ?? story.columns[0];
  const columns = t.stories.columns as Record<string, string | undefined>;

  const headline = story.headline;
  const value =
    headline === null || headline.value === null
      ? '--'
      : typeof headline.value === 'string'
        ? headline.value
        : headline.format === 'percent'
          ? `${(headline.value * 100).toFixed(0)}%`
          : headline.format === 'integer'
            ? Math.round(headline.value).toLocaleString(locale)
            : headline.value.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 });

  return (
    <LocaleLink href={`/stories/${story.slug}`} className="group block h-full">
      <article className="panel flex h-full flex-col p-3 transition group-hover:border-crimson/40 sm:p-4">
        <p className="label">{t.stories.names[key]}</p>
        <h3 className="mt-0.5 text-[15px] font-semibold leading-snug text-ink sm:text-[16px]">
          {t.stories.questions[key]}
        </h3>

        {/* Ответ -- крупно и сразу: карточка существует ради него. */}
        <p className="mt-2.5 flex flex-wrap items-baseline gap-x-2">
          <span className="nums text-[24px] font-bold leading-none tracking-tight text-crimsonText sm:text-[28px]">
            {value}
          </span>
          {headline?.of && <span className="min-w-0 truncate text-[13.5px] text-muted">{headline.of}</span>}
        </p>

        {story.rows.length > 0 ? (
          <ol className="mt-3 space-y-1 border-t border-hairline pt-2.5">
            {story.rows.slice(0, 3).map((row) => {
              const code = countryCode(row.country);
              const figure = row.values[lead?.key ?? ''] ?? null;

              return (
                <li key={`${row.place}:${row.title}`} className="flex items-center gap-2 text-[13.5px]">
                  <span className="nums w-4 shrink-0 text-right text-dim">{row.place}</span>
                  {code ? <Flag code={code} title={row.country ?? ''} size="sm" /> : <span className="w-[14px]" />}
                  <span className="min-w-0 flex-1 truncate text-muted">
                    {row.teamNumber !== null && <span className="nums mr-1 text-dim">{row.teamNumber}</span>}
                    {row.title}
                  </span>
                  <span className="nums shrink-0 font-semibold text-ink">
                    {typeof figure === 'number'
                      ? lead?.format === 'percent'
                        ? `${(figure * 100).toFixed(0)}%`
                        : lead?.format === 'integer'
                          ? Math.round(figure).toLocaleString(locale)
                          : figure.toLocaleString(locale, { minimumFractionDigits: 1, maximumFractionDigits: 1 })
                      : (figure ?? '--')}
                  </span>
                </li>
              );
            })}
          </ol>
        ) : (
          <p className="mt-3 border-t border-hairline pt-2.5 text-[13px] text-dim">{t.stories.noData}</p>
        )}

        <p
          className={cx(
            'mt-auto pt-3 text-[13px] text-muted transition group-hover:text-crimsonText',
            story.rows.length === 0 && 'pt-2',
          )}
        >
          {lead ? columns[lead.label] ?? '' : ''} {'·'} {t.stories.openStory} {'→'}
        </p>
      </article>
    </LocaleLink>
  );
}
