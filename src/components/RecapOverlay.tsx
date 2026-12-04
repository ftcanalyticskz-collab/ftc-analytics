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
export function RecapOverlay({ children, onClose }: { children: ReactNode; onClose: () => void }) {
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
  if (!mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      className="fixed inset-0 z-[90] flex items-start justify-center overflow-auto bg-void/80 p-3 backdrop-blur-sm sm:p-6"
    >
      <div className="recap-in my-auto w-full max-w-2xl">{children}</div>
    </div>,
    document.body,
  );
}
