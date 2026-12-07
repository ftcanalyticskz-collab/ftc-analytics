'use client';

import { createPortal } from 'react-dom';
import { useEffect, useState, type ReactNode } from 'react';

/**
 * Разбор сидит поверх страницы: ничего под ним не двигается, пока он открыт.
 *
 * Один компонент для обоих разборов -- сезонного и турнирного: разошедшиеся
 * копии рано или поздно разъезжаются в размере и поведении, а пользователь
 * ждёт от них одного и того же окна.
 *
 * Запорталено в `body`: панели на сайте используют `backdrop-blur`, а это
 * становится containing block для `position: fixed` внутри них.
 */
export function RecapOverlay({
  children,
  onClose,
  wide,
}: {
  children: ReactNode;
  onClose: () => void;
  /** Турнирный разбор несёт таблицы шире сезонной карточки -- `2xl` их обрезает. */
  wide?: boolean;
}) {
  /**
   * Разбор турнира решает открыться прямо в адресе (`?recap=1`), а не только
   * по клику на клиенте, как было у разбора сезона -- значит, этот компонент
   * теперь попадает и в серверный рендер, где портала ещё нет и быть не
   * может. Первый клиентский проход обязан отрисовать то же самое, что и
   * сервер (иначе React расходится при гидратации), поэтому портал появляется
   * только после монтирования, не раньше.
   */
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  /**
   * Пока окно открыто, страница под ним не должна ехать своим скроллом:
   * на телефоне тач по фону иначе листает её сквозь затемнение, а не
   * прокручивает само окно.
   */
  useEffect(() => {
    const { overflow } = document.body.style;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
    };
  }, []);

  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-auto bg-void/80 backdrop-blur-sm sm:items-start sm:p-6"
    >
      {/* Своя кнопка закрытия поверх всего, видна только на телефоне: внутри
          окна прокрутка своя, и закрыть крестиком карточки можно только у
          самого верха -- после прокрутки вниз до него не дотянуться. Эта же
          кнопка видна всегда, где бы ни был скролл. */}
      <button
        type="button"
        onClick={onClose}
        aria-label="Close"
        className="fixed right-3 z-[91] flex h-9 w-9 items-center justify-center rounded-full border border-hairline bg-panel/90 text-[18px] text-ink backdrop-blur sm:hidden"
        style={{ top: 'calc(env(safe-area-inset-top) + 0.75rem)' }}
      >
        {'✕'}
      </button>

      {/* На телефоне окно -- во весь экран (своя внутренняя прокрутка,
          верхний отступ только под safe-area), от `sm` и выше -- карточка
          с полями, как и раньше. */}
      <div
        className={`recap-in flex h-[100dvh] w-full flex-col overflow-y-auto pt-[env(safe-area-inset-top)] sm:my-auto sm:h-auto sm:pt-0 ${wide ? 'sm:max-w-5xl' : 'sm:max-w-2xl'}`}
      >
        {children}
      </div>
    </div>,
    document.body,
  );
}
