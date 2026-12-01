import { LocaleLink } from '@/components/LocaleLink';
import { StoryCard } from '@/components/stories/StoryCard';
import type { Dict } from '@/lib/i18n';
import type { Story } from '@/lib/stories';

/**
 * Один разбор на главной, с ссылкой на остальные.
 *
 * Один, а не все семь: обзорная страница разборов -- это семь запросов к
 * провайдеру, и ставить их на главную значило бы платить за них каждым
 * холодным заходом на самую посещаемую страницу сайта. Одна карточка стоит
 * один запрос и делает ту же работу -- говорит, что такой раздел есть и что в
 * нём настоящие числа, а не оглавление.
 */
export function StoryStrip({
  story,
  season,
  t,
  locale,
}: {
  story: Story;
  season: number;
  t: Dict;
  locale: string;
}) {
  if (story.rows.length === 0) return null;

  return (
    <section className="space-y-2 sm:space-y-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-[14px] font-bold uppercase tracking-[0.14em] text-ink">{t.stories.title}</h2>
        <LocaleLink
          href={`/${season}/stories`}
          className="text-[13.5px] text-muted transition hover:text-crimsonText"
        >
          {t.stories.backToAll} {'→'}
        </LocaleLink>
      </header>

      {/* Карточка занимает половину ширины на широком экране: в полную ширину
          один разбор читается как главное содержимое страницы, которым он не
          является. */}
      <div className="grid grid-cols-1 gap-2 lg:grid-cols-2 lg:gap-3">
        <StoryCard story={story} t={t} locale={locale} />
      </div>
    </section>
  );
}
