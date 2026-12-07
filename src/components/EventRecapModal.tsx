'use client';

import { useRouter } from 'next/navigation';
import type { ReactNode } from 'react';
import { RecapOverlay } from './RecapOverlay';

/**
 * Разбор турнира -- тем же окном, что и разбор сезона на профиле команды:
 * тот же размер, тот же способ закрыться, то же место на экране. Отличается
 * только обратный адрес -- он снимает `recap=1` со страницы турнира, а не
 * просто прячет локальное состояние.
 */
export function EventRecapModal({ closeHref, children }: { closeHref: string; children: ReactNode }) {
  const router = useRouter();

  return (
    <RecapOverlay wide onClose={() => router.push(closeHref, { scroll: false })}>
      {children}
    </RecapOverlay>
  );
}
