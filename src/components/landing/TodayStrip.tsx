import { LocaleLink } from '@/components/LocaleLink';
import { FeedCard } from '@/components/feed/FeedCard';
import { DataFreshness } from '@/components/feed/DataFreshness';
import type { Dict } from '@/lib/i18n';
import type { FeedPage } from '@/lib/feed';

/**
 * Полоса FTC Today на главной.
 *
 * Стоит выше рекордов и турниров, и это отвечает на вопрос, с которым на сайт
 * заходят: что происходит в FTC сейчас. Рекорд сезона меняется раз в месяц,
 * список турниров -- раз в неделю; эта полоса меняется каждый день
 * соревнований, и ради неё страницу открывают заново.
 *
 * Четыре записи, не больше. Полоса здесь затем, чтобы человек понял, что лента
 * есть и в ней есть что-то новое, -- читают её на своей странице. Полная лента
 * на главной вытеснила бы всё остальное: в разгар сезона в ней двести записей.
 */
export function TodayStrip({
  page,
  season,
  t,
  locale,
}: {
  page: FeedPage;
  season: number;
  t: Dict;
  locale: string;
}) {
  const items = page.items.slice(0, 4);
  if (items.length === 0) return null;

  return (
    <section className="space-y-2 sm:space-y-3">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="flex items-center gap-2 text-[14px] font-bold uppercase tracking-[0.14em] text-ink">
          {page.counts.live > 0 && <span className="live-dot" aria-hidden />}
          {t.today.title}
        </h2>
        <LocaleLink
          href={`/${season}/today`}
          className="text-[13.5px] text-muted transition hover:text-crimsonText"
        >
          {t.today.seeAll} {'→'}
        </LocaleLink>
      </header>

      <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 lg:gap-3 2xl:grid-cols-3">
        {items.map((item) => (
          <li key={item.id}>
            <FeedCard item={item} t={t} locale={locale} />
          </li>
        ))}
      </ul>

      <DataFreshness checkedAt={page.snapshotAt} t={t} locale={locale} />
    </section>
  );
}
