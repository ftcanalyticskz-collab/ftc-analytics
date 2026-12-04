'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { Dict } from '@/lib/i18n';
import type { PendingLogo } from '@/lib/adminStore';
import { Panel } from '../ui';

/**
 * Логотипы, присланные с профилей команд, одним списком.
 *
 * Не публикуются сами: команда может прислать что угодно, и в файл
 * `public/team-logos` его кладёт человек, своими руками, после того как
 * посмотрел картинку. Кнопка здесь только снимает запись со счётчика.
 */
export function LogoSubmissions({ logos, t }: { logos: PendingLogo[]; t: Dict }) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);

  async function markReviewed(id: string) {
    setBusy(id);
    await fetch('/api/admin', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'reviewLogo', id }),
    }).catch(() => null);
    setBusy(null);
    router.refresh();
  }

  if (logos.length === 0) return null;

  return (
    <Panel title={`${t.admin.logosTitle} (${logos.length})`} bodyClassName="space-y-2">
      <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {logos.map((logo) => (
          <li
            key={logo.id}
            className="flex items-center gap-3 rounded-lg border border-hairline bg-panel2/50 p-2"
          >
            <img
              src={logo.dataUrl}
              alt=""
              className="h-12 w-12 shrink-0 rounded-md bg-panel object-contain"
            />
            <div className="min-w-0 flex-1">
              <span className="nums block text-[13.5px] font-bold text-ink">{logo.teamNumber}</span>
              <span className="block truncate text-[12px] text-dim">
                {logo.fileName} · {(logo.byteSize / 1024).toFixed(0)} KB
              </span>
            </div>
            <button
              type="button"
              onClick={() => markReviewed(logo.id)}
              disabled={busy === logo.id}
              className="shrink-0 rounded-lg border border-hairline px-2.5 py-1 text-[12px] font-bold uppercase tracking-[0.06em] text-muted transition hover:border-crimson/50 hover:text-crimsonText disabled:opacity-40"
            >
              {t.admin.logoReviewed}
            </button>
          </li>
        ))}
      </ul>
    </Panel>
  );
}
