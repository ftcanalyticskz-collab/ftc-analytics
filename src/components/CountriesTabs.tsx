import { LocaleLink } from '@/components/LocaleLink';
import type { Dict } from '@/lib/i18n';
import { cx } from './ui';

/**
 * Две страницы раздела «Страны»: таблица стран и билеты.
 *
 * Это ссылки, а не вкладки `Tabs`: вкладки живут в `?tab=` одной страницы, а
 * здесь два разных адреса со своими расчётами, и каждая должна открываться
 * по ссылке сама по себе.
 */
export function CountriesTabs({ active, t }: { active: 'table' | 'tickets'; t: Dict }) {
  const items = [
    { id: 'table', href: '/countries', label: t.countries.title },
    { id: 'tickets', href: '/countries/tickets', label: t.tickets.title },
  ] as const;

  /**
   * Пилюли, а не подчёркнутые вкладки.
   *
   * Подчёркнутыми рисуется переключатель этапа ниже по странице, и два
   * одинаковых ряда подряд читались как один набор вкладок, разорванный
   * фильтром. Разделы раздела -- другой уровень, и выглядеть он должен иначе.
   */
  return (
    <div className="flex items-center gap-1.5">
      {items.map((item) => (
        <LocaleLink
          key={item.id}
          href={item.href}
          aria-current={item.id === active ? 'page' : undefined}
          className={cx(
            'rounded-lg border px-3 py-1.5 text-[13px] font-semibold transition',
            item.id === active
              ? 'border-crimson/45 bg-crimson/12 text-crimsonText'
              : 'border-hairline text-dim hover:border-crimson/25 hover:text-ink',
          )}
        >
          {item.label}
        </LocaleLink>
      ))}
    </div>
  );
}
