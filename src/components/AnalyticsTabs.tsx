import Link from 'next/link';
import { cx } from './ui';

/**
 * Прогнозы и сравнение -- одна вкладка в меню, две страницы внутри.
 *
 * Это один вопрос, заданный с двух сторон: «кто сильнее на поле» и «чем эти
 * команды отличаются». В меню они занимали два пункта из одиннадцати и
 * выглядели как разные разделы, хотя приходят в них подряд: посмотрел
 * сравнение -- поставил те же команды в симулятор.
 *
 * Серверный компонент: это две ссылки, здесь нечему быть интерактивным.
 */
export function AnalyticsTabs({
  active,
  season,
  labels,
}: {
  active: 'predictions' | 'compare';
  season: number;
  labels: { predictions: string; compare: string };
}) {
  const tabs = [
    { id: 'predictions' as const, href: `/${season}/predictions`, label: labels.predictions },
    { id: 'compare' as const, href: `/${season}/compare`, label: labels.compare },
  ];

  return (
    <div className="mb-2.5 flex w-fit max-w-full items-center gap-0.5 rounded-xl border border-hairline bg-panel2 p-0.5 sm:mb-4">
      {tabs.map((tab) => (
        <Link
          key={tab.id}
          href={tab.href}
          aria-current={tab.id === active ? 'page' : undefined}
          className={cx(
            'rounded-lg px-3 py-1.5 text-[13.5px] font-bold transition sm:px-4 sm:text-[14px]',
            tab.id === active
              ? 'bg-crimsonDeep text-white'
              : 'text-muted hover:bg-panel hover:text-ink',
          )}
        >
          {tab.label}
        </Link>
      ))}
    </div>
  );
}
