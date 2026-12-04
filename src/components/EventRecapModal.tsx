'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { Modal } from './Modal';

/**
 * Разбор турнира -- окном поверх страницы, а не блоком над вкладками.
 *
 * Раньше он раздвигал страницу: вкладки и таблицы под ним прыгали вниз, а
 * при закрытии -- обратно. Окно не двигает ничего вокруг себя и закрывается
 * туда же, откуда открылось, -- на тот же адрес без `recap=1`.
 */
export function EventRecapModal({
  closeHref,
  title,
  subtitle,
  children,
}: {
  closeHref: string;
  title: string;
  subtitle?: string;
  children: ReactNode;
}) {
  const router = useRouter();

  return (
    <Modal
      open
      onClose={() => router.push(closeHref, { scroll: false })}
      title={title}
      subtitle={subtitle}
      size="full"
      bodyClassName="p-0"
    >
      {children}
    </Modal>
  );
}
